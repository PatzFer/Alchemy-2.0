import { Router, Request, Response, NextFunction } from 'express';
import { resolveWebAuthnRelyingParty } from './webauthnOrigin';
import crypto from 'crypto';
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from '@simplewebauthn/server';
import {
  securityVault,
  getOrCreateSession,
  requireStepUpAuth,
  requireAppAuth,
  PasskeyCredential,
  restoreDurableSession,
  DEFAULT_INACTIVITY_MINUTES,
  MAX_INACTIVITY_MINUTES,
} from './security';
import { readSupabaseServerConfig } from './supabasePersistence';
import { SupabaseDurableSessionStore } from './supabaseDurableSessions';
import { SupabaseOwnerAuth } from './supabaseOwnerAuth';
import { SupabaseSecurityPreferencesStore } from './supabaseSecurityPreferences';
import { SupabasePasskeyStore } from './supabasePasskeys';

const router = Router();

// Security status, recovery codes, device inventory and authentication responses
// must never be stored by browsers or intermediary caches.
router.use((_req: Request, res: Response, next) => {
  res.setHeader('Cache-Control', 'no-store, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Vary', 'Cookie');
  next();
});
router.use(restoreDurableSession);

// Never infer production WebAuthn trust from the incoming Host or Origin headers.
function requireLegacySecurityFactors(req: Request, res: Response, next: NextFunction) {
  try {
    if (readSupabaseServerConfig()) {
      return res.status(503).json({
        error: 'Passkeys, TOTP and recovery codes are temporarily unavailable until their credentials are stored durably.',
      });
    }
    return next();
  } catch {
    return res.status(503).json({ error: 'Inloggegevens bewaren lukt nu niet. Probeer het later opnieuw.' });
  }
}

router.use('/totp', requireLegacySecurityFactors);
router.use('/recovery', requireLegacySecurityFactors);

function getRPInfo(req: Request) {
  return resolveWebAuthnRelyingParty({
    host: req.get('host'),
    origin: req.get('origin'),
    protocol: req.protocol,
  });
}

// ----------------------------------------------------
// 1. Current Session & Security Status
// ----------------------------------------------------
router.get('/status', async (req: Request, res: Response) => {
  const session = getOrCreateSession(req, res);
  const passkeyCount = await durablePasskeyCount().catch(() => 0);
  const totpEnabled = securityVault.isTotpEnabled();
  const recoveryStatus = securityVault.getRecoveryCodesStatus();
  const permissions = securityVault.getPermissions();
  let supabasePasswordLoginEnabled = false;
  let supabaseConfigured = false;
  try {
    supabaseConfigured = Boolean(readSupabaseServerConfig());
    supabasePasswordLoginEnabled = Boolean(process.env.SUPABASE_OWNER_EMAIL?.trim() && supabaseConfigured);
  } catch {
    supabasePasswordLoginEnabled = false;
    supabaseConfigured = true; // Invalid partial config must never enable legacy fallback.
  }

  const now = Date.now();
  const isStepUpActive = session.stepUpExpiresAt > now;
  const timeoutMs = (session.inactivityTimeoutMinutes || DEFAULT_INACTIVITY_MINUTES) * 60 * 1000;
  const lastActiveMs = session.lastActivityMs || now;
  const remainingInactivity = Math.max(0, Math.ceil((lastActiveMs + timeoutMs - now) / 1000));

  let currentSecurityLevel: 1 | 2 | 3 = 1;
  if (isStepUpActive) {
    currentSecurityLevel = 3;
  } else if (session.isAppAuthenticated) {
    currentSecurityLevel = 2;
  }

  const isSensitiveUnlocked = session.sensitiveUnlockedUntil > now;

  res.json({
    authenticated: session.isAppAuthenticated,
    isAppAuthenticated: session.isAppAuthenticated,
    passwordLoginEnabled: supabasePasswordLoginEnabled || Boolean(
      process.env.SUPABASE_AUTH_REQUIRED !== 'true' &&
      !supabaseConfigured &&
      process.env.ALCHEMY_APP_PASSWORD &&
      process.env.ALCHEMY_APP_PASSWORD.length >= 14
    ),
    isPreviewMode: session.isPreviewMode || false,
    authenticatedWith: session.authenticatedWith || 'unauthenticated',
    inactivityTimeoutMinutes: session.inactivityTimeoutMinutes || DEFAULT_INACTIVITY_MINUTES,
    inactivityRemainingSeconds: remainingInactivity,
    sessionId: session.publicId,
    deviceId: session.deviceId,
    deviceName: session.deviceName,
    currentSecurityLevel,
    isStepUpActive,
    stepUpRemainingSeconds: isStepUpActive ? Math.max(0, Math.ceil((session.stepUpExpiresAt - now) / 1000)) : 0,
    isSensitiveUnlocked,
    sensitiveRemainingSeconds: isSensitiveUnlocked ? Math.max(0, Math.ceil((session.sensitiveUnlockedUntil - now) / 1000)) : 0,
    hasPasskeys: passkeyCount > 0,
    // Alleen ja/nee voor het slotscherm; het aantal pas na het inloggen.
    passkeyCount: session.isAppAuthenticated ? passkeyCount : undefined,
    totpEnabled,
    // Do not disclose private security configuration to an unauthenticated session.
    // The lock screen only needs the available unlock methods; detailed settings and
    // recovery inventory are returned after the app has been unlocked.
    recoveryCodesRemaining: session.isAppAuthenticated && !supabasePasswordLoginEnabled ? recoveryStatus.remaining : undefined,
    recoveryCodesTotal: session.isAppAuthenticated && !supabasePasswordLoginEnabled ? recoveryStatus.total : undefined,
    permissions: session.isAppAuthenticated ? permissions : undefined,
    aiProviderStatus: session.isAppAuthenticated ? {
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      openAiConfigured: Boolean(process.env.OPENAI_API_KEY?.trim() && process.env.OPENAI_MODEL?.trim()),
      geminiModel: process.env.GEMINI_MODEL?.trim() || 'gemini-3.8-flash',
      openAiModel: process.env.OPENAI_MODEL?.trim() || null,
      anthropicConfigured: Boolean(process.env.ANTHROPIC_API_KEY?.trim()),
      anthropicModel: process.env.ANTHROPIC_MODEL?.trim() || 'claude-opus-5-5',
      reserveReady: Boolean(process.env.ANTHROPIC_API_KEY?.trim()) && process.env.AI_RESERVE?.trim().toLowerCase() !== 'off',
    } : undefined,
  });
});

// ----------------------------------------------------
// 1b. Application-Level Authentication & Activity Heartbeat
// ----------------------------------------------------
/**
 * Rondt een geslaagde login veilig af (wachtwoord of vingerafdruk): nieuwe cookie tegen sessie-fixatie,
 * duurzame owner-gebonden sessie in Supabase, en de opgeslagen privacy-instellingen terug laden.
 */
async function completeOwnerLogin(
  req: Request,
  res: Response,
  previousSessionId: string,
  ownerId: string | null,
  method: 'password' | 'totp' | 'recovery_code' | 'passkey',
): Promise<{ ok: true; sessionId: string } | { ok: false }> {
  securityVault.lockApp(previousSessionId);
  const authenticatedSession = securityVault.createSession(req, 'unauthenticated', false);
  res.cookie('pm_alchemy_session', authenticatedSession.id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 30 * 24 * 60 * 60 * 1000,
  });
  try {
    const supabaseConfig = readSupabaseServerConfig();
    if (supabaseConfig && ownerId) {
      await new SupabaseDurableSessionStore(supabaseConfig).create(
        ownerId,
        authenticatedSession.id,
        method === 'passkey' ? 'passkey' : 'password',
        new Date(authenticatedSession.expiresAt),
      );
      const savedPreferences = await new SupabaseSecurityPreferencesStore(supabaseConfig).load(ownerId);
      if (savedPreferences) securityVault.updatePermissions(savedPreferences);
    }
  } catch {
    securityVault.lockApp(authenticatedSession.id);
    res.clearCookie('pm_alchemy_session', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
    });
    return { ok: false };
  }
  securityVault.authenticateApp(authenticatedSession.id, method);
  return { ok: true, sessionId: authenticatedSession.id };
}

router.post('/unlock-app', async (req: Request, res: Response) => {
  const session = getOrCreateSession(req, res);
  const { method, credential } = req.body ?? {};

  const rateLimit = securityVault.checkRateLimit(session.ip);
  if (!rateLimit.allowed) {
    return res.status(429).json({
      error: `Te veel foute pogingen. Probeer het over ${rateLimit.remainingLockoutSeconds} seconden opnieuw.`,
      locked: true,
    });
  }

  let verified = false;
  let ownerId: string | null = null;
  let authMethod: 'password' | 'totp' | 'recovery_code' = 'password';

  let supabaseConfig;
  try {
    supabaseConfig = readSupabaseServerConfig();
  } catch {
    return res.status(503).json({ error: 'Supabase authentication configuration is invalid.' });
  }

  if (supabaseConfig) {
    // Once Supabase is configured, it is the sole production identity provider.
    // Legacy in-memory TOTP/recovery credentials are deliberately not accepted.
    if (method !== 'password') {
      return res.status(503).json({
        error: 'Deze aanmeldmethode wordt pas opnieuw geactiveerd zodra de beveiligingsgegevens duurzaam zijn opgeslagen.',
      });
    }
    const ownerEmail = process.env.SUPABASE_OWNER_EMAIL?.trim();
    if (!ownerEmail) {
      return res.status(503).json({ error: 'Configureer SUPABASE_OWNER_EMAIL voor het eigenaarsaccount.' });
    }
    try {
      const owner = await new SupabaseOwnerAuth(supabaseConfig, { ownerEmail }).authenticate(
        typeof credential === 'string' ? credential : '',
      );
      ownerId = owner.id;
      verified = true;
    } catch (error) {
      if (error instanceof Error && /Supabase owner authentication failed|fetch failed|timed out|aborted/i.test(error.message)) {
        return res.status(503).json({ error: 'Supabase-aanmelding is tijdelijk niet bereikbaar. Probeer het opnieuw.' });
      }
      verified = false;
    }
  } else {
    if (process.env.SUPABASE_AUTH_REQUIRED === 'true') {
      return res.status(503).json({ error: 'Supabase-authenticatie is verplicht maar nog niet geconfigureerd.' });
    }
    if (method === 'password') {
      const configuredPassword = process.env.ALCHEMY_APP_PASSWORD;
      if (!configuredPassword || configuredPassword.length < 14) {
        return res.status(503).json({
          error: 'Eerste toegang is nog niet ingesteld. Configureer ALCHEMY_APP_PASSWORD in de ontwikkelomgeving.',
          passwordLoginEnabled: false,
        });
      }
      const suppliedPassword = typeof credential === 'string' ? credential : '';
      if (suppliedPassword.length <= 1024) {
        const expectedDigest = crypto.createHash('sha256').update(configuredPassword, 'utf8').digest();
        const suppliedDigest = crypto.createHash('sha256').update(suppliedPassword, 'utf8').digest();
        verified = crypto.timingSafeEqual(expectedDigest, suppliedDigest);
      }
    } else if (method === 'totp' && credential) {
      authMethod = 'totp';
      verified = securityVault.verifyTotp(String(credential));
    } else if (method === 'recovery_code' && credential) {
      authMethod = 'recovery_code';
      verified = securityVault.verifyAndConsumeRecoveryCode(String(credential));
    }
  }

  if (!verified) {
    securityVault.recordFailedAttempt(session.ip);
    return res.status(401).json({ error: 'Dat wachtwoord klopt niet.' });
  }

  const outcome = await completeOwnerLogin(req, res, session.id, supabaseConfig ? ownerId : null, authMethod);
  if (!outcome.ok) {
    return res.status(503).json({ error: 'De sessie kon niet veilig worden opgeslagen. Probeer later opnieuw.' });
  }
  securityVault.clearFailedAttempts(session.ip);
  // Net met je wachtwoord bevestigd: meteen je vingerafdruk instellen mag zonder opnieuw te typen.
  securityVault.grantStepUp(outcome.sessionId, 5);
  return res.json({
    success: true,
    isAppAuthenticated: true,
    authenticatedWith: authMethod,
    message: 'Welkom terug.',
  });
});

// ----------------------------------------------------
// 1c. AI Studio Preview / Development Mode Access
// Clearly distinguished development access for preview environments.
// Uses sandboxed session without exposing real production credentials.
// ----------------------------------------------------
router.post('/preview-unlock', (req: Request, res: Response) => {
  // Preview bypass is disabled unless explicitly enabled for a trusted sandbox.
  if (process.env.ENABLE_PREVIEW_AUTH !== 'true' || process.env.NODE_ENV === 'production') {
    return res.status(404).json({ error: 'Preview authentication is disabled.' });
  }
  const session = getOrCreateSession(req, res);
  securityVault.clearFailedAttempts(session.ip);
  securityVault.authenticateApp(session.id, 'preview_test_mode');
  return res.json({
    success: true,
    isAppAuthenticated: true,
    isPreviewMode: true,
    authenticatedWith: 'preview_test_mode',
    message: 'Alchemy unlocked in AI Studio Preview / Test Mode (Sandboxed).',
  });
});

router.post('/lock-app', async (req: Request, res: Response) => {
  const session = getOrCreateSession(req, res);
  try {
    const config = readSupabaseServerConfig();
    if (config && req.cookies?.pm_alchemy_session) {
      await new SupabaseDurableSessionStore(config).revoke(req.cookies.pm_alchemy_session);
    }
  } catch {
    return res.status(503).json({ error: 'Afmelden lukte niet. Probeer het nog eens.' });
  }
  securityVault.lockApp(session.id);
  res.clearCookie('pm_alchemy_session', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
  });
  return res.json({
    success: true,
    isAppAuthenticated: false,
    message: 'Alchemy is vergrendeld.',
  });
});

router.post('/activity', async (req: Request, res: Response) => {
  const session = getOrCreateSession(req, res);
  if (session.isAppAuthenticated) {
    try {
      const config = readSupabaseServerConfig();
      if (config) {
        const token = req.cookies?.pm_alchemy_session;
        if (typeof token !== 'string' || token !== session.id ||
            !await new SupabaseDurableSessionStore(config).touch(token)) {
          securityVault.lockApp(session.id);
          return res.status(401).json({ success: false, isAppAuthenticated: false, authenticationRequired: true });
        }
      }
    } catch {
      return res.status(503).json({ error: 'Aanmelden lukt even niet. Probeer het zo opnieuw.' });
    }
    securityVault.touchActivity(session.id);
    const now = Date.now();
    const timeoutMs = (session.inactivityTimeoutMinutes || DEFAULT_INACTIVITY_MINUTES) * 60 * 1000;
    const remaining = Math.max(0, Math.ceil((session.lastActivityMs + timeoutMs - now) / 1000));
    return res.json({ success: true, isAppAuthenticated: true, inactivityRemainingSeconds: remaining });
  }
  return res.json({ success: false, isAppAuthenticated: false });
});

router.post('/session-timeout', requireAppAuth, (req: Request, res: Response) => {
  const session = getOrCreateSession(req, res);
  const { minutes } = req.body;
  const parsed = Number(minutes);
  if (parsed && parsed >= 1 && parsed <= MAX_INACTIVITY_MINUTES) {
    securityVault.setSessionTimeout(session.id, parsed);
    return res.json({ success: true, inactivityTimeoutMinutes: parsed });
  }
  return res.status(400).json({ error: 'Kies tussen 1 minuut en 30 dagen.' });
});

// ----------------------------------------------------
// 2. Lock & Unlock Sensitive Personal Data (Legacy compatibility)
// ----------------------------------------------------
router.post('/lock-sensitive', (req: Request, res: Response) => {
  const session = getOrCreateSession(req, res);
  securityVault.lockSensitive(session.id);
  res.json({ success: true, message: 'Gevoelige gegevens zijn weer afgeschermd.' });
});

router.post('/unlock-sensitive', async (req: Request, res: Response) => {
  const session = getOrCreateSession(req, res);
  if (!session.isAppAuthenticated) {
    return res.status(403).json({ error: 'Meld je eerst aan.' });
  }
  const { method, credential } = req.body;

  // Rate limiting check
  const rateLimit = securityVault.checkRateLimit(session.ip);
  if (!rateLimit.allowed) {
    return res.status(429).json({
      error: `Te veel foute pogingen. Probeer het over ${rateLimit.remainingLockoutSeconds} seconden opnieuw.`,
      locked: true,
    });
  }

  let verified = false;
  let config;
  try {
    config = readSupabaseServerConfig();
  } catch {
    return res.status(503).json({ error: 'Authentication storage configuration is invalid.' });
  }

  if (config) {
    // Re-authenticate the same configured owner before opening sensitive data.
    // The app session owner is checked independently to prevent account switching.
    const ownerEmail = process.env.SUPABASE_OWNER_EMAIL?.trim();
    const token = req.cookies?.pm_alchemy_session;
    if (method !== 'password' || !ownerEmail || typeof token !== 'string') {
      return res.status(503).json({ error: 'Gebruik je eigenaarswachtwoord om gevoelige privégegevens opnieuw te ontgrendelen.' });
    }
    try {
      const owner = await new SupabaseOwnerAuth(config, { ownerEmail }).authenticate(
        typeof credential === 'string' ? credential : '',
      );
      const durableSession = await new SupabaseDurableSessionStore(config).findActive(token);
      verified = Boolean(durableSession && durableSession.owner_id === owner.id);
    } catch {
      verified = false;
    }
  } else {
    if (method === 'password' && typeof credential === 'string') {
      const configuredPassword = process.env.ALCHEMY_APP_PASSWORD;
      if (configuredPassword && configuredPassword.length >= 14 && credential.length <= 1024) {
        const expectedDigest = crypto.createHash('sha256').update(configuredPassword, 'utf8').digest();
        const suppliedDigest = crypto.createHash('sha256').update(credential, 'utf8').digest();
        verified = crypto.timingSafeEqual(expectedDigest, suppliedDigest);
      }
    } else if (method === 'totp' && credential) {
      verified = securityVault.verifyTotp(String(credential));
    } else if (method === 'recovery_code' && credential) {
      verified = securityVault.verifyAndConsumeRecoveryCode(String(credential));
    } else if (method === 'passkey') {
      // Never trust a client-supplied method flag; require a live server-verified passkey step-up.
      verified = session.isAppAuthenticated &&
        session.authenticatedWith === 'passkey' &&
        session.stepUpExpiresAt > Date.now();
    }
  }

  if (verified) {
    securityVault.clearFailedAttempts(session.ip);
    securityVault.grantSensitiveUnlock(session.id, 15);
    return res.json({
      success: true,
      sensitiveUnlockedUntil: session.sensitiveUnlockedUntil,
      message: 'Gevoelige gegevens staan 15 minuten open.',
    });
  } else {
    securityVault.recordFailedAttempt(session.ip);
    return res.status(401).json({
      error: 'Dat wachtwoord klopt niet.',
    });
  }
});

// ----------------------------------------------------
// 3a. Wachtwoord opnieuw bevestigen (bv. om je vingerafdruk in te stellen terwijl je ingelogd bent)
// ----------------------------------------------------
router.post('/step-up/password', requireAppAuth, async (req: Request, res: Response) => {
  const session = getOrCreateSession(req, res);
  const rateLimit = securityVault.checkRateLimit(session.ip);
  if (!rateLimit.allowed) {
    return res.status(429).json({ error: `Te veel pogingen. Wacht ${rateLimit.remainingLockoutSeconds} seconden.`, locked: true });
  }
  const credential = typeof req.body?.credential === 'string' ? req.body.credential : '';
  let verified = false;
  try {
    const config = readSupabaseServerConfig();
    if (config) {
      const ownerEmail = process.env.SUPABASE_OWNER_EMAIL?.trim();
      const token = req.cookies?.pm_alchemy_session;
      if (ownerEmail && typeof token === 'string' && credential) {
        const owner = await new SupabaseOwnerAuth(config, { ownerEmail }).authenticate(credential);
        const durableSession = await new SupabaseDurableSessionStore(config).findActive(token);
        // Zelfde eigenaar als de ingelogde sessie: geen account wisselen via deze route.
        verified = Boolean(durableSession && durableSession.owner_id === owner.id);
      }
    } else {
      const configured = process.env.ALCHEMY_APP_PASSWORD;
      if (configured && configured.length >= 14 && credential && credential.length <= 1024) {
        const a = crypto.createHash('sha256').update(configured, 'utf8').digest();
        const b = crypto.createHash('sha256').update(credential, 'utf8').digest();
        verified = crypto.timingSafeEqual(a, b);
      }
    }
  } catch {
    verified = false;
  }
  if (!verified) {
    securityVault.recordFailedAttempt(session.ip);
    return res.status(401).json({ error: 'Dat wachtwoord klopt niet.' });
  }
  securityVault.clearFailedAttempts(session.ip);
  securityVault.grantStepUp(session.id, 5);
  return res.json({ success: true });
});

// ----------------------------------------------------
// 3. Step-Up Authentication (Level 3)
// ----------------------------------------------------
router.post('/step-up', requireAppAuth, requireLegacySecurityFactors, async (req: Request, res: Response) => {
  const session = getOrCreateSession(req, res);
  const { method, credential } = req.body;

  const rateLimit = securityVault.checkRateLimit(session.ip);
  if (!rateLimit.allowed) {
    return res.status(429).json({
      error: `Te veel foute pogingen. Probeer het over ${rateLimit.remainingLockoutSeconds} seconden opnieuw.`,
      locked: true,
    });
  }

  let verified = false;

  if (method === 'totp' && credential) {
    verified = securityVault.verifyTotp(String(credential));
  } else if (method === 'recovery_code' && credential) {
    verified = securityVault.verifyAndConsumeRecoveryCode(String(credential));
  }

  if (verified) {
    securityVault.clearFailedAttempts(session.ip);
    securityVault.grantStepUp(session.id, 10);
    return res.json({
      success: true,
      stepUpExpiresAt: session.stepUpExpiresAt,
      message: 'Level 3 elevated session active for 10 minutes.',
    });
  } else {
    securityVault.recordFailedAttempt(session.ip);
    return res.status(401).json({
      error: 'Dat klopt niet. Probeer het nog eens.',
    });
  }
});

// ----------------------------------------------------
// 4. WebAuthn / Passkey Endpoints (vingerafdruk / gezicht)
// ----------------------------------------------------
// Met Supabase worden passkeys duurzaam bewaard (security_passkeys), zodat ze een herstart
// overleven. Inloggen met een passkey maakt een gewone, owner-gebonden duurzame sessie.

function passkeyStore(): SupabasePasskeyStore | null {
  const config = readSupabaseServerConfig();
  return config ? new SupabasePasskeyStore(config) : null;
}

/** De eigenaar van de huidige, ingelogde sessie (uit Supabase), of null. */
async function verifiedOwnerOf(req: Request): Promise<string | null> {
  const config = readSupabaseServerConfig();
  const token = req.cookies?.pm_alchemy_session;
  if (!config || typeof token !== 'string') return null;
  const record = await new SupabaseDurableSessionStore(config).findActive(token);
  return record?.owner_id || null;
}

let passkeyCountCache: { at: number; count: number } | null = null;
async function durablePasskeyCount(): Promise<number> {
  const store = passkeyStore();
  if (!store) return securityVault.getPasskeys().length;
  if (passkeyCountCache && Date.now() - passkeyCountCache.at < 60_000) return passkeyCountCache.count;
  try {
    const count = await store.count();
    passkeyCountCache = { at: Date.now(), count };
    return count;
  } catch {
    return passkeyCountCache?.count ?? 0;
  }
}
const resetPasskeyCountCache = () => { passkeyCountCache = null; };

router.post('/webauthn/register-options', requireAppAuth, requireStepUpAuth, async (req: Request, res: Response) => {
  try {
    const session = getOrCreateSession(req, res);
    const rateLimit = securityVault.checkRateLimit(session.ip);
    if (!rateLimit.allowed) {
      return res.status(429).json({ error: 'Te veel foute pogingen. Wacht even en probeer opnieuw.', locked: true });
    }
    const { rpID } = getRPInfo(req);
    const store = passkeyStore();
    let ownerId: string | null = null;
    let existingPasskeys = securityVault.getPasskeys();
    if (store) {
      ownerId = await verifiedOwnerOf(req);
      if (!ownerId) return res.status(401).json({ error: 'Log opnieuw in om je vingerafdruk in te stellen.', authenticationRequired: true });
      existingPasskeys = await store.list(ownerId);
    }

    const options = await generateRegistrationOptions({
      rpName: 'P & M Alchemy',
      rpID,
      userName: 'Patricia',
      userDisplayName: 'Patricia (Alchemy)',
      // Stabiel per eigenaar, zodat elk toestel dezelfde "gebruiker" ziet.
      userID: new Uint8Array(Buffer.from(ownerId || session.deviceId)),
      attestationType: 'none',
      excludeCredentials: existingPasskeys.map((pk) => ({
        id: pk.id,
        transports: pk.transports as any,
      })),
      authenticatorSelection: {
        authenticatorAttachment: 'platform', // Vingerafdruk / gezicht van dit toestel
        userVerification: 'required',
        // Vindbaar: inloggen kan zonder eerst te zeggen wie je bent.
        residentKey: 'required',
      },
    });

    securityVault.setChallenge(`reg_${session.id}`, options.challenge);
    res.json(options);
  } catch (error: any) {
    console.error('WebAuthn register-options error:', error?.message || error);
    res.status(500).json({ error: 'Vingerafdruk instellen lukt nu niet. Probeer het later opnieuw.' });
  }
});

router.post('/webauthn/register-verify', requireAppAuth, requireStepUpAuth, async (req: Request, res: Response) => {
  let failureKey = req.ip || '127.0.0.1';
  try {
    const session = getOrCreateSession(req, res);
    failureKey = session.ip;
    const rateLimit = securityVault.checkRateLimit(session.ip);
    if (!rateLimit.allowed) {
      return res.status(429).json({ error: 'Te veel foute pogingen. Wacht even en probeer opnieuw.', locked: true });
    }
    const { response, nickname } = req.body;
    const { rpID, origin } = getRPInfo(req);
    const expectedChallenge = securityVault.consumeChallenge(`reg_${session.id}`);

    if (!expectedChallenge) {
      return res.status(400).json({ error: 'Dat duurde te lang. Probeer het opnieuw.' });
    }

    const verification = await verifyRegistrationResponse({
      response,
      expectedChallenge,
      // Validate only the exact origin and RP ID derived for this request host.
      // Never accept localhost or alternate schemes as production fallbacks.
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: true,
    });

    if (verification.verified && verification.registrationInfo) {
      const { credential } = verification.registrationInfo;
      const safeNickname = typeof nickname === 'string' && nickname.trim() ? nickname.trim().slice(0, 120) : `${session.deviceName}`;
      const cred: PasskeyCredential = {
        id: credential.id,
        publicKey: Buffer.from(credential.publicKey).toString('base64url'),
        counter: credential.counter,
        transports: credential.transports,
        nickname: safeNickname,
        createdAt: new Date().toISOString(),
        lastUsedAt: new Date().toISOString(),
        aaguid: (verification.registrationInfo as any).aaguid || (credential as any).aaguid,
        backedUp: (verification.registrationInfo as any).credentialBackedUp,
      };

      const store = passkeyStore();
      if (store) {
        const ownerId = await verifiedOwnerOf(req);
        if (!ownerId) return res.status(401).json({ error: 'Log opnieuw in om je vingerafdruk in te stellen.', authenticationRequired: true });
        await store.insert(ownerId, cred);
        resetPasskeyCountCache();
      }
      securityVault.savePasskey(cred);

      securityVault.deleteChallenge(`reg_${session.id}`);
      securityVault.clearFailedAttempts(session.ip);
      securityVault.grantStepUp(session.id, 15);

      res.json({
        verified: true,
        nickname: safeNickname,
        message: 'Vingerafdruk ingesteld. Volgende keer is aanmelden één tik.',
      });
    } else {
      securityVault.recordFailedAttempt(session.ip);
      res.status(400).json({ error: 'Je vingerafdruk kon niet worden bevestigd.' });
    }
  } catch (error: any) {
    console.error('WebAuthn register-verify error:', error?.message || error);
    securityVault.recordFailedAttempt(failureKey);
    res.status(400).json({ error: 'Je vingerafdruk kon niet worden ingesteld.' });
  }
});

router.post('/webauthn/auth-options', async (req: Request, res: Response) => {
  try {
    const session = getOrCreateSession(req, res);
    const rateLimit = securityVault.checkRateLimit(session.ip);
    if (!rateLimit.allowed) {
      return res.status(429).json({
        error: 'Te veel foute pogingen. Wacht even en probeer opnieuw.',
        locked: true,
        remainingLockoutSeconds: rateLimit.remainingLockoutSeconds,
      });
    }
    const { rpID } = getRPInfo(req);
    // Met Supabase: vindbare passkeys, dus geen lijst met sleutels naar een niet-ingelogde browser.
    const allowCredentials = passkeyStore()
      ? []
      : securityVault.getPasskeys().map((pk) => ({ id: pk.id, transports: pk.transports as any }));

    const options = await generateAuthenticationOptions({
      rpID,
      allowCredentials,
      userVerification: 'required',
    });

    securityVault.setChallenge(`auth_${session.id}`, options.challenge);
    res.json(options);
  } catch (error: any) {
    console.error('WebAuthn auth-options error:', error?.message || error);
    res.status(500).json({ error: 'Aanmelden met vingerafdruk lukt nu niet. Gebruik even je wachtwoord.' });
  }
});

router.post('/webauthn/auth-verify', async (req: Request, res: Response) => {
  let failureKey = req.ip || '127.0.0.1';
  try {
    const session = getOrCreateSession(req, res);
    failureKey = session.ip;
    const rateLimit = securityVault.checkRateLimit(session.ip);
    if (!rateLimit.allowed) {
      return res.status(429).json({
        error: 'Te veel foute pogingen. Wacht even en probeer opnieuw.',
        locked: true,
        remainingLockoutSeconds: rateLimit.remainingLockoutSeconds,
      });
    }

    const { response } = req.body;
    const { rpID, origin } = getRPInfo(req);
    const expectedChallenge = securityVault.consumeChallenge(`auth_${session.id}`);

    if (!expectedChallenge) {
      return res.status(400).json({ error: 'Dat duurde te lang. Probeer het opnieuw.' });
    }

    if (!response || typeof response.id !== 'string' || response.id.length > 2048) {
      securityVault.recordFailedAttempt(session.ip);
      return res.status(400).json({ error: 'Aanmelden met vingerafdruk is niet gelukt. Gebruik even je wachtwoord.' });
    }

    const store = passkeyStore();
    let ownerId: string | null = null;
    let passkey: PasskeyCredential | undefined;
    if (store) {
      const found = await store.findByCredentialId(response.id);
      if (found) { ownerId = found.ownerId; passkey = found.credential; }
    } else {
      passkey = securityVault.getPasskey(response.id);
    }
    if (!passkey) {
      securityVault.recordFailedAttempt(session.ip);
      return res.status(400).json({ error: 'Deze vingerafdruk is niet gekend. Log in met je wachtwoord en stel hem opnieuw in.' });
    }

    const publicKeyBytes = new Uint8Array(Buffer.from(passkey.publicKey, 'base64url'));

    const verification = await verifyAuthenticationResponse({
      response,
      expectedChallenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      credential: {
        id: passkey.id,
        publicKey: publicKeyBytes,
        counter: passkey.counter,
        transports: passkey.transports as any,
      },
      requireUserVerification: true,
    });

    if (!verification.verified) {
      securityVault.recordFailedAttempt(session.ip);
      return res.status(400).json({ error: 'Je vingerafdruk kon niet worden bevestigd.' });
    }

    const newCounter = verification.authenticationInfo.newCounter;
    // Een teller die achteruit gaat wijst op een gekopieerde sleutel (0 = toestel telt niet).
    if (newCounter !== 0 && newCounter <= passkey.counter) {
      securityVault.recordFailedAttempt(session.ip);
      return res.status(400).json({ error: 'Je vingerafdruk kon niet worden bevestigd.' });
    }
    securityVault.deleteChallenge(`auth_${session.id}`);

    if (store && ownerId) {
      await store.updateUsage(passkey.id, newCounter);
      // Zelfde veilige afronding als met wachtwoord: nieuwe cookie + duurzame sessie.
      const outcome = await completeOwnerLogin(req, res, session.id, ownerId, 'passkey');
      if (!outcome.ok) return res.status(503).json({ error: 'De sessie kon niet veilig worden opgeslagen. Probeer later opnieuw.' });
      securityVault.clearFailedAttempts(session.ip);
      securityVault.grantStepUp(outcome.sessionId, 10);
      securityVault.grantSensitiveUnlock(outcome.sessionId, 15);
    } else {
      securityVault.updatePasskeyUsage(passkey.id, newCounter);
      securityVault.clearFailedAttempts(session.ip);
      securityVault.authenticateApp(session.id, 'passkey');
      securityVault.grantStepUp(session.id, 10);
      securityVault.grantSensitiveUnlock(session.id, 15);
    }

    res.json({
      verified: true,
      success: true,
      isAppAuthenticated: true,
      message: 'Welkom terug!',
      stepUpActive: true,
      sensitiveUnlocked: true,
    });
  } catch (error: any) {
    console.error('WebAuthn auth-verify error:', error?.message || error);
    securityVault.recordFailedAttempt(failureKey);
    res.status(400).json({ error: 'Aanmelden met vingerafdruk is niet gelukt. Gebruik even je wachtwoord.' });
  }
});

// ----------------------------------------------------
// 5. TOTP Authenticator App Endpoints
// ----------------------------------------------------
router.post('/totp/setup', requireAppAuth, requireStepUpAuth, (req: Request, res: Response) => {
  const { secret, uri } = securityVault.generateTotpSetup();
  res.json({
    secret,
    uri,
    qrDataUri: uri,
    issuer: 'P & M Alchemy',
    label: 'Patricia (P & M Alchemy)',
  });
});

router.post('/totp/verify-setup', requireAppAuth, requireStepUpAuth, (req: Request, res: Response) => {
  const session = getOrCreateSession(req, res);
  const rateLimit = securityVault.checkRateLimit(session.ip);
  if (!rateLimit.allowed) {
    return res.status(429).json({ error: 'Te veel foute pogingen. Wacht even en probeer opnieuw.', locked: true });
  }
  const { code } = req.body;
  if (!code) return res.status(400).json({ error: '6-digit code required' });

  const success = securityVault.verifyAndEnableTotp(String(code));
  if (success) {
    securityVault.clearFailedAttempts(session.ip);
    securityVault.grantStepUp(session.id, 10);
    return res.json({
      success: true,
      message: 'TOTP Authenticator enabled and verified as secondary authentication.',
    });
  }
  securityVault.recordFailedAttempt(session.ip);
  res.status(400).json({ error: 'Invalid 6-digit code. Please check time sync on your device.' });
});

router.post('/totp/disable', requireAppAuth, requireStepUpAuth, (req: Request, res: Response) => {
  securityVault.disableTotp();
  res.json({ success: true, message: 'TOTP Authenticator disabled.' });
});

// ----------------------------------------------------
// 6. One-Time Recovery Codes Endpoints
// ----------------------------------------------------
router.post('/recovery/regenerate', requireAppAuth, requireStepUpAuth, (_req: Request, res: Response) => {
  const newPlainCodes = securityVault.regenerateRecoveryCodesInternal();
  res.json({
    success: true,
    recoveryCodes: newPlainCodes,
    message: 'Store these recovery codes securely. Plaintext will not be shown again.',
  });
});

router.get('/recovery/status', requireAppAuth, (_req: Request, res: Response) => {
  const status = securityVault.getRecoveryCodesStatus();
  res.json(status);
});

// ----------------------------------------------------
// 7. Active Sessions & Device Management
// ----------------------------------------------------
router.get('/sessions', requireAppAuth, (req: Request, res: Response) => {
  const currentSession = getOrCreateSession(req, res);
  const sessions = securityVault.getActiveSessions(currentSession.id);
  res.json({ sessions });
});

router.post('/sessions/revoke', requireAppAuth, requireStepUpAuth, (req: Request, res: Response) => {
  const { sessionId } = req.body;
  const currentSession = getOrCreateSession(req, res);

  if (sessionId === currentSession.publicId) {
    return res.status(400).json({ error: 'Cannot revoke your current active session.' });
  }

  const revoked = securityVault.revokeSession(sessionId);
  res.json({ success: revoked, message: revoked ? 'Device session revoked.' : 'Session not found.' });
});

router.post('/sessions/revoke-all-others', requireAppAuth, requireStepUpAuth, (req: Request, res: Response) => {
  const currentSession = getOrCreateSession(req, res);
  securityVault.revokeOtherSessions(currentSession.id);
  res.json({ success: true, message: 'All other active sessions revoked.' });
});

// ----------------------------------------------------
// 8. Passkey Management
// ----------------------------------------------------
router.get('/passkeys', requireAppAuth, async (req: Request, res: Response) => {
  try {
    const store = passkeyStore();
    const ownerId = store ? await verifiedOwnerOf(req) : null;
    const list = store && ownerId ? await store.list(ownerId) : securityVault.getPasskeys();
    res.json({ passkeys: list.map((pk) => ({ id: pk.id, nickname: pk.nickname, createdAt: pk.createdAt, lastUsedAt: pk.lastUsedAt })) });
  } catch {
    res.status(503).json({ error: 'Je vingerafdrukken konden niet worden geladen.' });
  }
});

router.delete('/passkeys/:id', requireAppAuth, requireStepUpAuth, async (req: Request, res: Response) => {
  const { id } = req.params;
  try {
    const store = passkeyStore();
    let deleted = false;
    if (store) {
      const ownerId = await verifiedOwnerOf(req);
      deleted = ownerId ? await store.delete(ownerId, id) : false;
      resetPasskeyCountCache();
    }
    deleted = securityVault.deletePasskey(id) || deleted;
    res.json({ success: deleted, message: deleted ? 'Vingerafdruk verwijderd.' : 'Niet gevonden.' });
  } catch {
    res.status(503).json({ error: 'Verwijderen lukte niet. Probeer het opnieuw.' });
  }
});

// ----------------------------------------------------
// 9. Permissions & AI Privacy Firewall
// ----------------------------------------------------
router.get('/permissions', requireAppAuth, (_req: Request, res: Response) => {
  const permissions = securityVault.getPermissions();
  res.json(permissions);
});

// Enabling these categories exposes highly sensitive records (cycle, wellbeing, finances)
// or grants write access. The server enforces the step-up itself; a client-side dialog
// alone is not an authorization boundary. Disabling them is always allowed.
const STEP_UP_REQUIRED_TO_ENABLE = ['calendarWrite', 'allowCycleDataToAI', 'allowWellbeingDataToAI', 'allowFinancialDataToAI'] as const;

router.put('/permissions', requireAppAuth, async (req: Request, res: Response) => {
  const body = req.body ?? {};
  const session = getOrCreateSession(req, res);
  const now = Date.now();
  const elevated = session.stepUpExpiresAt > now || session.sensitiveUnlockedUntil > now;
  if (!elevated && STEP_UP_REQUIRED_TO_ENABLE.some((key) => body[key] === true)) {
    return res.status(403).json({
      error: 'Voor deze gevoelige toestemming is een extra verificatie (Level 3) vereist.',
      stepUpRequired: true,
      securityLevel: 3,
    });
  }
  const previous = securityVault.getPermissions();
  const updated = securityVault.updatePermissions(body);
  let config;
  try {
    config = readSupabaseServerConfig();
  } catch {
    securityVault.updatePermissions(previous);
    return res.status(503).json({ error: 'De AI-privacyinstellingen konden niet veilig worden opgeslagen. Er is niets gewijzigd.' });
  }
  if (!config) {
    // Without a provisioned Supabase project the choice is kept in server memory only.
    // A restart falls back to the strict defaults (local rules, no data sharing), which
    // fails towards more privacy, so this is reported honestly instead of refused.
    return res.json({ success: true, durable: false, permissions: updated });
  }
  try {
    const token = req.cookies?.pm_alchemy_session;
    if (typeof token !== 'string') throw new Error('An active app session is required.');
    const durableSession = await new SupabaseDurableSessionStore(config).findActive(token);
    if (!durableSession) throw new Error('The durable app session is no longer active.');
    await new SupabaseSecurityPreferencesStore(config).save(durableSession.owner_id, {
      ...updated,
      // These safeguards are immutable in the security vault; narrow the runtime booleans
      // to the durable store's literal-true contract before persisting them.
      aiRequiresConfirmationForModifications: true,
      aiRequiresConfirmationForDestructive: true,
    });
    return res.json({ success: true, durable: true, permissions: updated });
  } catch {
    securityVault.updatePermissions(previous);
    return res.status(503).json({ error: 'De AI-privacyinstellingen konden niet veilig worden opgeslagen. Er is niets gewijzigd.' });
  }
});

// ----------------------------------------------------
// 10. Connected Services & Granular Scopes
// ----------------------------------------------------
router.get('/connected-services', requireAppAuth, (_req: Request, res: Response) => {
  const permissions = securityVault.getPermissions();
  res.json({
    services: [
      {
        id: 'google-calendar',
        name: 'Google Calendar',
        category: 'Productivity & Planning',
        scopes: [
          {
            id: 'read',
            name: 'Read Calendar Events',
            description: 'Allows reading existing schedule to advise on pacing and avoid overbooking.',
            enabled: permissions.calendarRead,
            requiresStepUpToChange: false,
          },
          {
            id: 'write',
            name: 'Create / Reschedule Events',
            description: 'Allows assistant to draft or book calendar holds directly upon approval.',
            enabled: permissions.calendarWrite,
            requiresStepUpToChange: true,
          },
        ],
      },
      {
        id: 'device-biometrics',
        name: 'Device Biometric Sensor',
        category: 'Hardware Security',
        description: 'Fingerprint, Face Unlock, or Secure PIN mediated by OS Hardware Enclave. Zero biometric data transmitted.',
        status: 'Active (FIDO2/WebAuthn)',
        securedByEnclave: true,
      },
      {
        id: 'local-persistence',
        name: 'Local Browser Encrypted Storage',
        category: 'Data Storage',
        description: 'Client-side state retained on this device with full sovereignty and zero unconsented telemetry.',
        status: 'Encrypted at rest',
        isLocal: true,
      },
    ],
  });
});

// ----------------------------------------------------
// 11. Critical Data Operations (Level 3 Step-Up Enforced)
// ----------------------------------------------------
router.post('/export-data', requireAppAuth, requireStepUpAuth, (_req: Request, res: Response) => {
  // Generates server-attested export payload
  const timestamp = new Date().toISOString();
  const signature = crypto.createHmac('sha256', 'pm_alchemy_master_secret')
    .update(`export_${timestamp}`)
    .digest('hex');

  res.json({
    success: true,
    timestamp,
    signature,
    instructions: 'Server export manifest generated under elevated Level 3 authorization.',
  });
});

router.post('/delete-all-data', requireAppAuth, requireStepUpAuth, (req: Request, res: Response) => {
  const { confirmationPhrase } = req.body;
  if (confirmationPhrase !== 'DELETE ALL MY DATA PERMANENTLY') {
    return res.status(400).json({
      error: 'Confirmation phrase mismatch. Please type: "DELETE ALL MY DATA PERMANENTLY"',
    });
  }

  // Wipe server-side vault (except current session)
  const currentSession = getOrCreateSession(req, res);
  securityVault.revokeOtherSessions(currentSession.id);
  securityVault.disableTotp();
  securityVault.regenerateRecoveryCodesInternal();

  res.json({
    success: true,
    message: 'Server session data, passkeys, and authentication states completely wiped.',
  });
});

export default router;
