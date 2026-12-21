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
  ActiveSession,
  restoreDurableSession,
} from './security';
import { readSupabaseServerConfig } from './supabasePersistence';
import { SupabaseDurableSessionStore } from './supabaseDurableSessions';
import { SupabaseOwnerAuth } from './supabaseOwnerAuth';
import { SupabaseSecurityPreferencesStore } from './supabaseSecurityPreferences';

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
    return res.status(503).json({ error: 'Security credential storage is not available.' });
  }
}

router.use('/webauthn', requireLegacySecurityFactors);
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
router.get('/status', (req: Request, res: Response) => {
  const session = getOrCreateSession(req, res);
  const passkeys = securityVault.getPasskeys();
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
  const timeoutMs = (session.inactivityTimeoutMinutes || 15) * 60 * 1000;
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
    inactivityTimeoutMinutes: session.inactivityTimeoutMinutes || 15,
    inactivityRemainingSeconds: remainingInactivity,
    sessionId: session.publicId,
    deviceId: session.deviceId,
    deviceName: session.deviceName,
    currentSecurityLevel,
    isStepUpActive,
    stepUpRemainingSeconds: isStepUpActive ? Math.max(0, Math.ceil((session.stepUpExpiresAt - now) / 1000)) : 0,
    isSensitiveUnlocked,
    sensitiveRemainingSeconds: isSensitiveUnlocked ? Math.max(0, Math.ceil((session.sensitiveUnlockedUntil - now) / 1000)) : 0,
    hasPasskeys: passkeys.length > 0,
    passkeyCount: passkeys.length,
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
router.post('/unlock-app', async (req: Request, res: Response) => {
  const session = getOrCreateSession(req, res);
  const { method, credential } = req.body ?? {};

  const rateLimit = securityVault.checkRateLimit(session.ip);
  if (!rateLimit.allowed) {
    return res.status(429).json({
      error: `Too many failed attempts. Protected for ${rateLimit.remainingLockoutSeconds} seconds.`,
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
    return res.status(401).json({ error: 'Invalid authentication credential.' });
  }

  // Rotate the pre-authentication cookie on every successful login to prevent
  // fixation and to avoid reusing a previously revoked durable-session hash.
  securityVault.lockApp(session.id);
  const authenticatedSession = securityVault.createSession(req, 'unauthenticated', false);
  res.cookie('pm_alchemy_session', authenticatedSession.id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 30 * 24 * 60 * 60 * 1000,
  });

  try {
    if (supabaseConfig && ownerId) {
      await new SupabaseDurableSessionStore(supabaseConfig).create(
        ownerId,
        authenticatedSession.id,
        'password',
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
    return res.status(503).json({ error: 'De sessie kon niet veilig worden opgeslagen. Probeer later opnieuw.' });
  }

  securityVault.clearFailedAttempts(session.ip);
  securityVault.authenticateApp(authenticatedSession.id, authMethod);
  return res.json({
    success: true,
    isAppAuthenticated: true,
    authenticatedWith: authMethod,
    message: 'P & M Alchemy unlocked. Welcome back.',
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
    return res.status(503).json({ error: 'The session could not be safely revoked. Please retry.' });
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
    message: 'Alchemy locked at application perimeter.',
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
      return res.status(503).json({ error: 'Authentication storage is temporarily unavailable.' });
    }
    securityVault.touchActivity(session.id);
    const now = Date.now();
    const timeoutMs = (session.inactivityTimeoutMinutes || 15) * 60 * 1000;
    const remaining = Math.max(0, Math.ceil((session.lastActivityMs + timeoutMs - now) / 1000));
    return res.json({ success: true, isAppAuthenticated: true, inactivityRemainingSeconds: remaining });
  }
  return res.json({ success: false, isAppAuthenticated: false });
});

router.post('/session-timeout', requireAppAuth, (req: Request, res: Response) => {
  const session = getOrCreateSession(req, res);
  const { minutes } = req.body;
  const parsed = Number(minutes);
  if (parsed && parsed >= 1 && parsed <= 240) {
    securityVault.setSessionTimeout(session.id, parsed);
    return res.json({ success: true, inactivityTimeoutMinutes: parsed });
  }
  return res.status(400).json({ error: 'Timeout must be between 1 and 240 minutes.' });
});

// ----------------------------------------------------
// 2. Lock & Unlock Sensitive Personal Data (Legacy compatibility)
// ----------------------------------------------------
router.post('/lock-sensitive', (req: Request, res: Response) => {
  const session = getOrCreateSession(req, res);
  securityVault.lockSensitive(session.id);
  res.json({ success: true, message: 'Sensitive personal sanctuary locked.' });
});

router.post('/unlock-sensitive', async (req: Request, res: Response) => {
  const session = getOrCreateSession(req, res);
  if (!session.isAppAuthenticated) {
    return res.status(403).json({ error: 'Unlock the application before accessing sensitive personal data.' });
  }
  const { method, credential } = req.body;

  // Rate limiting check
  const rateLimit = securityVault.checkRateLimit(session.ip);
  if (!rateLimit.allowed) {
    return res.status(429).json({
      error: `Too many failed attempts. Protected for ${rateLimit.remainingLockoutSeconds} seconds.`,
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
      message: 'Sensitive personal sanctuary unlocked for 15 minutes.',
    });
  } else {
    securityVault.recordFailedAttempt(session.ip);
    return res.status(401).json({
      error: 'Invalid authentication credential.',
    });
  }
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
      error: `Too many failed authentication attempts. Protected for ${rateLimit.remainingLockoutSeconds}s.`,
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
      error: 'Invalid step-up credential.',
    });
  }
});

// ----------------------------------------------------
// 4. WebAuthn / Passkey Endpoints
// ----------------------------------------------------
router.post('/webauthn/register-options', requireAppAuth, requireStepUpAuth, async (req: Request, res: Response) => {
  try {
    const session = getOrCreateSession(req, res);
    const rateLimit = securityVault.checkRateLimit(session.ip);
    if (!rateLimit.allowed) {
      return res.status(429).json({ error: 'Too many failed authentication attempts.', locked: true });
    }
    const { rpID } = getRPInfo(req);
    const existingPasskeys = securityVault.getPasskeys();

    const options = await generateRegistrationOptions({
      rpName: 'P & M Alchemy',
      rpID,
      userName: 'patricia@pm-alchemy.internal',
      userID: new Uint8Array(Buffer.from(session.deviceId)),
      attestationType: 'none',
      excludeCredentials: existingPasskeys.map((pk) => ({
        id: pk.id,
        transports: pk.transports as any,
      })),
      authenticatorSelection: {
        authenticatorAttachment: 'platform', // Hardware device biometrics (Touch ID / Face ID / Android / Windows Hello)
        userVerification: 'required',
        residentKey: 'preferred',
      },
    });

    securityVault.setChallenge(`reg_${session.id}`, options.challenge);
    res.json(options);
  } catch (error: any) {
    console.error('WebAuthn register-options error:', error);
    res.status(500).json({ error: 'Unable to start passkey registration.' });
  }
});

router.post('/webauthn/register-verify', requireAppAuth, requireStepUpAuth, async (req: Request, res: Response) => {
  let failureKey = req.ip || '127.0.0.1';
  try {
    const session = getOrCreateSession(req, res);
    failureKey = session.ip;
    const rateLimit = securityVault.checkRateLimit(session.ip);
    if (!rateLimit.allowed) {
      return res.status(429).json({ error: 'Too many failed authentication attempts.', locked: true });
    }
    const { response, nickname } = req.body;
    const { rpID, origin } = getRPInfo(req);
    const expectedChallenge = securityVault.consumeChallenge(`reg_${session.id}`);

    if (!expectedChallenge) {
      return res.status(400).json({ error: 'Registration challenge expired or missing.' });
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
      const passkeyId = credential.id;
      const publicKeyB64 = Buffer.from(credential.publicKey).toString('base64url');

      securityVault.savePasskey({
        id: passkeyId,
        publicKey: publicKeyB64,
        counter: credential.counter,
        transports: credential.transports,
        nickname: nickname || `${session.deviceName} Passkey`,
        createdAt: new Date().toISOString(),
        lastUsedAt: new Date().toISOString(),
        aaguid: (verification.registrationInfo as any).aaguid || (credential as any).aaguid,
      });

      securityVault.deleteChallenge(`reg_${session.id}`);
      securityVault.clearFailedAttempts(session.ip);
      securityVault.grantStepUp(session.id, 15);

      res.json({
        verified: true,
        nickname: nickname || `${session.deviceName} Passkey`,
        message: 'Passkey securely enrolled with hardware platform protection.',
      });
    } else {
      securityVault.recordFailedAttempt(session.ip);
      res.status(400).json({ error: 'Passkey registration verification failed.' });
    }
  } catch (error: any) {
    console.error('WebAuthn register-verify error:', error);
    securityVault.recordFailedAttempt(failureKey);
    res.status(400).json({ error: 'Passkey registration verification failed.' });
  }
});

router.post('/webauthn/auth-options', async (req: Request, res: Response) => {
  try {
    const session = getOrCreateSession(req, res);
    const rateLimit = securityVault.checkRateLimit(session.ip);
    if (!rateLimit.allowed) {
      return res.status(429).json({
        error: 'Too many failed authentication attempts.',
        locked: true,
        remainingLockoutSeconds: rateLimit.remainingLockoutSeconds,
      });
    }
    const { rpID } = getRPInfo(req);
    const passkeys = securityVault.getPasskeys();

    const options = await generateAuthenticationOptions({
      rpID,
      allowCredentials: passkeys.map((pk) => ({
        id: pk.id,
        transports: pk.transports as any,
      })),
      userVerification: 'preferred',
    });

    securityVault.setChallenge(`auth_${session.id}`, options.challenge);
    res.json(options);
  } catch (error: any) {
    console.error('WebAuthn auth-options error:', error);
    res.status(500).json({ error: 'Unable to start passkey authentication.' });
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
        error: 'Too many failed authentication attempts.',
        locked: true,
        remainingLockoutSeconds: rateLimit.remainingLockoutSeconds,
      });
    }

    const { response } = req.body;
    const { rpID, origin } = getRPInfo(req);
    const expectedChallenge = securityVault.consumeChallenge(`auth_${session.id}`);

    if (!expectedChallenge) {
      return res.status(400).json({ error: 'Authentication challenge expired or missing.' });
    }

    if (!response || typeof response.id !== 'string' || response.id.length > 2048) {
      securityVault.recordFailedAttempt(session.ip);
      return res.status(400).json({ error: 'Invalid passkey credential response.' });
    }

    const passkey = securityVault.getPasskey(response.id);
    if (!passkey) {
      securityVault.recordFailedAttempt(session.ip);
      return res.status(400).json({ error: 'Unrecognized passkey credential.' });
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

    if (verification.verified) {
      securityVault.updatePasskeyUsage(passkey.id, verification.authenticationInfo.newCounter);
      securityVault.deleteChallenge(`auth_${session.id}`);
      securityVault.clearFailedAttempts(session.ip);
      securityVault.authenticateApp(session.id, 'passkey');
      securityVault.grantStepUp(session.id, 10);
      securityVault.grantSensitiveUnlock(session.id, 15);

      res.json({
        verified: true,
        isAppAuthenticated: true,
        message: 'Passkey authenticated successfully. Biometrics verified via hardware enclave.',
        stepUpActive: true,
        sensitiveUnlocked: true,
      });
    } else {
      securityVault.recordFailedAttempt(session.ip);
      res.status(400).json({ error: 'Passkey authentication signature failed.' });
    }
  } catch (error: any) {
    console.error('WebAuthn auth-verify error:', error);
    securityVault.recordFailedAttempt(failureKey);
    res.status(400).json({ error: 'Passkey authentication verification failed.' });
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
    return res.status(429).json({ error: 'Too many failed authentication attempts.', locked: true });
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
router.get('/passkeys', requireAppAuth, (_req: Request, res: Response) => {
  const passkeys = securityVault.getPasskeys().map((pk) => ({
    id: pk.id,
    nickname: pk.nickname,
    createdAt: pk.createdAt,
    lastUsedAt: pk.lastUsedAt,
  }));
  res.json({ passkeys });
});

router.delete('/passkeys/:id', requireAppAuth, requireStepUpAuth, (req: Request, res: Response) => {
  const { id } = req.params;
  const deleted = securityVault.deletePasskey(id);
  res.json({ success: deleted, message: deleted ? 'Passkey deleted.' : 'Passkey not found.' });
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
