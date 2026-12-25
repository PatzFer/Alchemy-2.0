import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { generateSecret, generateURI, verifySync } from 'otplib';
import { readSupabaseServerConfig } from './supabasePersistence';
import { SupabaseDurableSessionStore } from './supabaseDurableSessions';
import { SupabaseSecurityPreferencesStore } from './supabaseSecurityPreferences';

/** Op je eigen toestel blijf je 7 dagen ingelogd zonder gebruik; gevoelige delen vragen apart om bevestiging. */
export const DEFAULT_INACTIVITY_MINUTES = 7 * 24 * 60;
export const MAX_INACTIVITY_MINUTES = 30 * 24 * 60;

export interface PasskeyCredential {
  id: string; // Base64URL string
  publicKey: string; // Base64URL string of public key
  counter: number;
  transports?: string[];
  nickname: string;
  createdAt: string;
  lastUsedAt: string;
  aaguid?: string;
  backedUp?: boolean;
}

export interface ActiveSession {
  id: string; // Internal HttpOnly-cookie credential; never expose in API responses.
  publicId: string; // Non-authenticating identifier safe for device-management UI.
  deviceId: string;
  deviceName: string;
  ip: string;
  userAgent: string;
  createdAt: string;
  expiresAt: number;
  lastActive: string;
  lastActivityMs: number;
  authenticatedWith: 'passkey' | 'totp' | 'recovery_code' | 'password' | 'preview_test_mode' | 'unauthenticated';
  isAppAuthenticated: boolean;
  isPreviewMode?: boolean;
  appAuthenticatedAt?: number;
  inactivityTimeoutMinutes: number; // default 7 dagen
  stepUpExpiresAt: number; // epoch ms
  sensitiveUnlockedUntil: number; // epoch ms
  isCurrent?: boolean;
}

export interface SecurityPermissions {
  calendarRead: boolean;
  calendarWrite: boolean;
  aiMayCreateTasks: boolean;
  aiRequiresConfirmationForModifications: boolean;
  aiRequiresConfirmationForDestructive: boolean;
  allowCycleDataToAI: boolean; // default FALSE - strictly private
  allowPersonalDataToAI: boolean;
  allowMarilunaDataToAI: boolean;
  allowFinancialDataToAI: boolean;
  allowWellbeingDataToAI: boolean; // default FALSE - strictly quarantined
  activeAiProvider: 'openai-server' | 'gemini-server' | 'anthropic-server' | 'local-rules';
}

export interface RecoveryCodeItem {
  codeHash: string;
  preview: string; // e.g., PMAL-****-3281
  used: boolean;
  usedAt?: string;
}

// In-Memory Master Security Vault for single-user Personal OS
class SecurityVault {
  // Passkeys
  private passkeys: Map<string, PasskeyCredential> = new Map();
  // TOTP
  private totpSecret: string | null = null;
  private tempTotpSecret: string | null = null;
  private totpEnabled: boolean = false;
  // Recovery codes (stored as SHA-256 hashes)
  private recoveryCodes: RecoveryCodeItem[] = [];
  // Active sessions
  private sessions: Map<string, ActiveSession> = new Map();
  private readonly maxSessions = 10000;
  // WebAuthn challenges are one-time, short-lived nonces. Keep the registry
  // bounded so abandoned browser ceremonies cannot grow server memory forever.
  private currentChallenges: Map<string, { challenge: string; expiresAt: number }> = new Map();
  private readonly challengeTtlMs = 5 * 60 * 1000;
  private readonly maxPendingChallenges = 5000;
  // Rate limiting / lockouts
  private failedAttempts: Map<string, { count: number; lockedUntil: number; updatedAt: number }> = new Map();
  private readonly failedAttemptTtlMs = 30 * 60 * 1000;
  private readonly maxFailedAttemptKeys = 10000;
  // Sliding-window quota for AI routes, independent from authentication lockouts.
  private aiRequestWindows: Map<string, number[]> = new Map();
  private readonly aiWindowMs = 60 * 1000;
  private readonly aiMaxRequestsPerWindow = 20;
  private readonly maxAiRateLimitKeys = 10000;
  // Permissions
  private permissions: SecurityPermissions = {
    calendarRead: true,
    calendarWrite: false, // Separate write permission
    aiMayCreateTasks: true,
    aiRequiresConfirmationForModifications: true, // Non-negotiable
    aiRequiresConfirmationForDestructive: true, // Non-negotiable
    allowCycleDataToAI: false, // Strict default: Cycle stays strictly within Personal domain
    // Explicit opt-in: no personal or business records are sent to Gemini by default.
    allowPersonalDataToAI: false,
    allowMarilunaDataToAI: false,
    allowFinancialDataToAI: false,
    allowWellbeingDataToAI: false, // Default quarantined: user explicitly permits in settings/module
    activeAiProvider: 'local-rules', // Explicit opt-in required before any workspace context is sent to an external AI provider
  };

  constructor() {
    // Generate initial recovery codes for initial onboarding
    this.regenerateRecoveryCodesInternal();
  }

  // ----------------------------------------------------
  // Rate Limiting & Lockout
  // ----------------------------------------------------
  public checkRateLimit(key: string): { allowed: boolean; remainingLockoutSeconds?: number } {
    const record = this.failedAttempts.get(key);
    const now = Date.now();
    if (record && now - record.updatedAt > this.failedAttemptTtlMs) {
      this.failedAttempts.delete(key);
      return { allowed: true };
    }
    if (record && record.lockedUntil > now) {
      return {
        allowed: false,
        remainingLockoutSeconds: Math.ceil((record.lockedUntil - now) / 1000),
      };
    }
    return { allowed: true };
  }

  public recordFailedAttempt(key: string): void {
    const now = Date.now();
    for (const [attemptKey, attempt] of this.failedAttempts.entries()) {
      if (now - attempt.updatedAt > this.failedAttemptTtlMs) this.failedAttempts.delete(attemptKey);
    }
    while (this.failedAttempts.size >= this.maxFailedAttemptKeys && !this.failedAttempts.has(key)) {
      const oldestKey = this.failedAttempts.keys().next().value;
      if (oldestKey === undefined) break;
      this.failedAttempts.delete(oldestKey);
    }
    const record = this.failedAttempts.get(key) || { count: 0, lockedUntil: 0, updatedAt: now };
    record.updatedAt = now;
    record.count += 1;
    if (record.count >= 5) {
      // 15-minute lock out
      record.lockedUntil = Date.now() + 15 * 60 * 1000;
      record.count = 0;
    }
    this.failedAttempts.set(key, record);
  }

  public clearFailedAttempts(key: string): void {
    this.failedAttempts.delete(key);
  }

  public consumeAiRequest(
    key: string,
    now = Date.now(),
  ): { allowed: boolean; remaining: number; retryAfterSeconds?: number } {
    // Prune expired windows and bound per-session state.
    for (const [sessionKey, timestamps] of this.aiRequestWindows.entries()) {
      const active = timestamps.filter((timestamp) => now - timestamp < this.aiWindowMs);
      if (active.length === 0) this.aiRequestWindows.delete(sessionKey);
      else this.aiRequestWindows.set(sessionKey, active);
    }

    const timestamps = this.aiRequestWindows.get(key) || [];
    if (timestamps.length >= this.aiMaxRequestsPerWindow) {
      const retryAfterSeconds = Math.max(1, Math.ceil((timestamps[0] + this.aiWindowMs - now) / 1000));
      return { allowed: false, remaining: 0, retryAfterSeconds };
    }

    if (!this.aiRequestWindows.has(key) && this.aiRequestWindows.size >= this.maxAiRateLimitKeys) {
      const oldestKey = this.aiRequestWindows.keys().next().value;
      if (oldestKey !== undefined) this.aiRequestWindows.delete(oldestKey);
    }
    timestamps.push(now);
    this.aiRequestWindows.set(key, timestamps);
    return { allowed: true, remaining: this.aiMaxRequestsPerWindow - timestamps.length };
  }

  // ----------------------------------------------------
  // Session Management
  // ----------------------------------------------------
  public createSession(
    req: Request,
    authMethod: ActiveSession['authenticatedWith'] = 'unauthenticated',
    isAppAuthenticated: boolean = false,
    sessionIdOverride?: string,
  ): ActiveSession {
    const sessionId = sessionIdOverride || crypto.randomBytes(32).toString('hex');
    if (!/^[a-f0-9]{64}$/i.test(sessionId)) throw new Error('A valid opaque session token is required.');
    const ip = req.ip || req.socket.remoteAddress || '127.0.0.1';
    const userAgent = req.headers['user-agent'] || 'Modern Web Platform';

    // Derive a clean device name from userAgent
    let deviceName = 'Personal Device';
    if (/android/i.test(userAgent)) deviceName = 'Android Mobile';
    else if (/iphone|ipad/i.test(userAgent)) deviceName = 'Apple iOS Device';
    else if (/macintosh/i.test(userAgent)) deviceName = 'macOS Workstation';
    else if (/windows/i.test(userAgent)) deviceName = 'Windows Workstation';
    else if (/linux/i.test(userAgent)) deviceName = 'Linux Client';

    const now = Date.now();
    const session: ActiveSession = {
      id: sessionId,
      publicId: crypto.randomUUID(),
      deviceId: crypto.createHash('sha256').update(ip + userAgent).digest('hex').substring(0, 12),
      deviceName,
      ip,
      userAgent,
      createdAt: new Date().toISOString(),
      expiresAt: now + 30 * 24 * 60 * 60 * 1000,
      lastActive: new Date().toISOString(),
      lastActivityMs: now,
      authenticatedWith: authMethod,
      isAppAuthenticated: isAppAuthenticated,
      appAuthenticatedAt: isAppAuthenticated ? now : undefined,
      inactivityTimeoutMinutes: DEFAULT_INACTIVITY_MINUTES,
      stepUpExpiresAt: (authMethod === 'passkey' || authMethod === 'totp' || authMethod === 'recovery_code') && isAppAuthenticated
        ? now + 10 * 60 * 1000 // 10 minutes step-up on fresh strong auth
        : 0,
      sensitiveUnlockedUntil: isAppAuthenticated ? now + 60 * 60 * 1000 : 0,
    };

    for (const [existingId, existing] of this.sessions.entries()) {
      if (existing.expiresAt <= now) this.sessions.delete(existingId);
    }
    if (this.sessions.size >= this.maxSessions) {
      const leastRecentlyActive = Array.from(this.sessions.entries())
        .sort((a, b) => a[1].lastActivityMs - b[1].lastActivityMs)[0];
      if (leastRecentlyActive) this.sessions.delete(leastRecentlyActive[0]);
    }

    this.sessions.set(sessionId, session);
    return session;
  }

  /** Rehydrate a verified, owner-bound durable session after a process restart. */
  public restoreAuthenticatedSession(
    req: Request,
    sessionId: string,
    authMethod: ActiveSession['authenticatedWith'],
    createdAt: string,
    lastActivityAt: string,
    expiresAt: string,
  ): ActiveSession {
    if (!['password', 'passkey', 'totp', 'recovery_code'].includes(authMethod)) {
      throw new Error('Unsupported durable authentication method.');
    }
    const createdMs = Date.parse(createdAt);
    const activityMs = Date.parse(lastActivityAt);
    const expiryMs = Date.parse(expiresAt);
    if (![createdMs, activityMs, expiryMs].every(Number.isFinite) ||
        expiryMs <= Date.now() || activityMs > Date.now() + 60_000) {
      throw new Error('Durable session timestamps are invalid or expired.');
    }
    const session = this.createSession(req, authMethod, true, sessionId);
    session.createdAt = new Date(createdMs).toISOString();
    session.lastActivityMs = activityMs;
    session.lastActive = new Date(activityMs).toISOString();
    session.expiresAt = expiryMs;
    // A restored session must re-authenticate before sensitive/administrative actions.
    session.stepUpExpiresAt = 0;
    session.sensitiveUnlockedUntil = 0;
    return session;
  }

  public getSession(sessionId: string): ActiveSession | undefined {
    const session = this.sessions.get(sessionId);
    if (session) {
      const now = Date.now();
      if (session.expiresAt <= now) {
        this.sessions.delete(sessionId);
        return undefined;
      }
      // Check inactivity timeout if app is authenticated
      if (session.isAppAuthenticated) {
        const timeoutMs = (session.inactivityTimeoutMinutes || DEFAULT_INACTIVITY_MINUTES) * 60 * 1000;
        if (now - (session.lastActivityMs || now) > timeoutMs) {
          session.isAppAuthenticated = false;
          session.stepUpExpiresAt = 0;
          session.sensitiveUnlockedUntil = 0;
        }
      }
      session.lastActive = new Date().toISOString();
    }
    return session;
  }

  public touchActivity(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (session && session.isAppAuthenticated) {
      session.lastActivityMs = Date.now();
      session.lastActive = new Date().toISOString();
    }
  }

  public authenticateApp(
    sessionId: string,
    method: 'passkey' | 'totp' | 'recovery_code' | 'password' | 'preview_test_mode'
  ): ActiveSession | undefined {
    const session = this.sessions.get(sessionId);
    if (session) {
      const now = Date.now();
      session.isAppAuthenticated = true;
      session.authenticatedWith = method;
      session.isPreviewMode = method === 'preview_test_mode';
      session.appAuthenticatedAt = now;
      session.lastActivityMs = now;
      session.lastActive = new Date().toISOString();
      const strongFactor = method === 'passkey' || method === 'totp' || method === 'recovery_code';
      // Password login establishes Level 2 only. Critical actions require a
      // separately verified strong factor and never inherit step-up privileges.
      session.stepUpExpiresAt = strongFactor ? now + 10 * 60 * 1000 : 0;
      session.sensitiveUnlockedUntil = strongFactor ? now + 15 * 60 * 1000 : 0;
    }
    return session;
  }

  public lockApp(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.isAppAuthenticated = false;
      session.isPreviewMode = false;
      session.stepUpExpiresAt = 0;
      session.sensitiveUnlockedUntil = 0;
      session.lastActive = new Date().toISOString();
    }
  }

  public setSessionTimeout(sessionId: string, minutes: number): void {
    const session = this.sessions.get(sessionId);
    if (session && minutes >= 1 && minutes <= MAX_INACTIVITY_MINUTES) {
      session.inactivityTimeoutMinutes = minutes;
    }
  }

  public getActiveSessions(currentSessionId: string): Array<{
    id: string;
    deviceId: string;
    deviceName: string;
    ip: string;
    userAgent: string;
    createdAt: string;
    lastActive: string;
    authenticatedWith: ActiveSession['authenticatedWith'];
    isAppAuthenticated: boolean;
    isPreviewMode?: boolean;
    appAuthenticatedAt?: number;
    inactivityTimeoutMinutes: number;
    isCurrent: boolean;
  }> {
    const now = Date.now();
    for (const [sessionId, session] of this.sessions.entries()) {
      if (session.expiresAt <= now) this.sessions.delete(sessionId);
    }
    return Array.from(this.sessions.values()).map((s) => ({
      id: s.publicId,
      deviceId: s.deviceId,
      deviceName: s.deviceName,
      ip: s.ip,
      userAgent: s.userAgent,
      createdAt: s.createdAt,
      lastActive: s.lastActive,
      authenticatedWith: s.authenticatedWith,
      isAppAuthenticated: s.isAppAuthenticated,
      isPreviewMode: s.isPreviewMode,
      appAuthenticatedAt: s.appAuthenticatedAt,
      inactivityTimeoutMinutes: s.inactivityTimeoutMinutes,
      isCurrent: s.id === currentSessionId,
    }));
  }

  // Device-management endpoints accept only the public identifier, never the
  // HttpOnly cookie credential used internally to authenticate API requests.
  public revokeSession(publicId: string): boolean {
    for (const [sessionId, session] of this.sessions.entries()) {
      if (session.publicId === publicId) return this.sessions.delete(sessionId);
    }
    return false;
  }

  public revokeOtherSessions(currentSessionId: string): void {
    for (const id of Array.from(this.sessions.keys())) {
      if (id !== currentSessionId) {
        this.sessions.delete(id);
      }
    }
  }

  public grantStepUp(sessionId: string, durationMinutes: number = 10): void {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.stepUpExpiresAt = Date.now() + durationMinutes * 60 * 1000;
      session.sensitiveUnlockedUntil = Date.now() + 15 * 60 * 1000;
    }
  }

  public grantSensitiveUnlock(sessionId: string, durationMinutes: number = 15): void {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.sensitiveUnlockedUntil = Date.now() + durationMinutes * 60 * 1000;
    }
  }

  public lockSensitive(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.sensitiveUnlockedUntil = 0;
      session.stepUpExpiresAt = 0;
    }
  }

  // ----------------------------------------------------
  // Passkey / WebAuthn Operations
  // ----------------------------------------------------
  public setChallenge(key: string, challenge: string, ttlMs: number = this.challengeTtlMs): void {
    if (!key || key.length > 256 || !challenge || challenge.length > 1024) {
      throw new Error('A valid WebAuthn challenge key and value are required.');
    }
    const now = Date.now();
    for (const [pendingKey, pending] of this.currentChallenges) {
      if (pending.expiresAt <= now) this.currentChallenges.delete(pendingKey);
    }

    // Bound memory use even if a client repeatedly requests new ceremonies.
    while (this.currentChallenges.size >= this.maxPendingChallenges) {
      const oldestKey = this.currentChallenges.keys().next().value;
      if (oldestKey === undefined) break;
      this.currentChallenges.delete(oldestKey);
    }

    this.currentChallenges.set(key, {
      challenge,
      expiresAt: now + Math.max(1, Math.min(ttlMs, this.challengeTtlMs)),
    });
  }

  public getChallenge(key: string): string | undefined {
    const pending = this.currentChallenges.get(key);
    if (!pending) return undefined;
    if (pending.expiresAt <= Date.now()) {
      this.currentChallenges.delete(key);
      return undefined;
    }
    return pending.challenge;
  }

  // Atomically remove a ceremony nonce before cryptographic verification so
  // concurrent/replayed submissions cannot both consume the same challenge.
  public consumeChallenge(key: string): string | undefined {
    const challenge = this.getChallenge(key);
    this.currentChallenges.delete(key);
    return challenge;
  }

  public deleteChallenge(key: string): void {
    this.currentChallenges.delete(key);
  }

  public getPasskeys(): PasskeyCredential[] {
    return Array.from(this.passkeys.values(), (credential) => ({
      ...credential,
      transports: credential.transports ? [...credential.transports] : undefined,
    }));
  }

  public getPasskey(id: string): PasskeyCredential | undefined {
    const credential = this.passkeys.get(id);
    return credential ? {
      ...credential,
      transports: credential.transports ? [...credential.transports] : undefined,
    } : undefined;
  }

  public savePasskey(cred: PasskeyCredential): void {
    if (!cred || typeof cred.id !== 'string' || !cred.id || cred.id.length > 2048 ||
        typeof cred.publicKey !== 'string' || !/^[A-Za-z0-9_-]+$/.test(cred.publicKey) || cred.publicKey.length > 8192 ||
        !Number.isSafeInteger(cred.counter) || cred.counter < 0 ||
        typeof cred.nickname !== 'string' || !cred.nickname.trim() || cred.nickname.length > 120 ||
        (cred.transports !== undefined && (!Array.isArray(cred.transports) ||
          cred.transports.some((item) => !['usb', 'nfc', 'ble', 'internal', 'hybrid'].includes(item))))) {
      throw new Error('Passkey credential data is invalid.');
    }
    this.passkeys.set(cred.id, {
      ...cred,
      nickname: cred.nickname.trim(),
      transports: cred.transports ? [...cred.transports] : undefined,
    });
  }

  public updatePasskeyUsage(id: string, counter: number): void {
    const cred = this.passkeys.get(id);
    // WebAuthn signature counters must never move backwards. Some authenticators
    // legitimately report zero, but an invalid or regressing value is not stored.
    if (!cred || !Number.isSafeInteger(counter) || counter < 0 || counter < cred.counter) return;
    cred.counter = counter;
    cred.lastUsedAt = new Date().toISOString();
  }

  public deletePasskey(id: string): boolean {
    return this.passkeys.delete(id);
  }

  // ----------------------------------------------------
  // TOTP Authenticator Operations
  // ----------------------------------------------------
  public isTotpEnabled(): boolean {
    return this.totpEnabled;
  }

  public generateTotpSetup(): { secret: string; uri: string } {
    const secret = generateSecret();
    this.tempTotpSecret = secret;
    const uri = generateURI({
      secret,
      label: 'P & M Alchemy (Patricia)',
      issuer: 'P & M Alchemy',
    });
    return { secret, uri };
  }

  public verifyAndEnableTotp(token: string): boolean {
    if (!this.tempTotpSecret || !/^\d{6}$/.test(String(token))) return false;
    const result = verifySync({ secret: this.tempTotpSecret, token });
    if (result.valid) {
      this.totpSecret = this.tempTotpSecret;
      this.tempTotpSecret = null;
      this.totpEnabled = true;
      return true;
    }
    return false;
  }

  public verifyTotp(token: string): boolean {
    if (!this.totpEnabled || !this.totpSecret || !/^\d{6}$/.test(String(token))) return false;
    const result = verifySync({ secret: this.totpSecret, token });
    return result.valid;
  }

  public disableTotp(): void {
    this.totpEnabled = false;
    this.totpSecret = null;
    this.tempTotpSecret = null;
  }

  // ----------------------------------------------------
  // One-Time Recovery Codes
  // ----------------------------------------------------
  public regenerateRecoveryCodesInternal(): string[] {
    const plainCodes: string[] = [];
    const newItems: RecoveryCodeItem[] = [];

    for (let i = 0; i < 8; i++) {
      const seg1 = crypto.randomBytes(2).toString('hex').toUpperCase();
      const seg2 = crypto.randomBytes(2).toString('hex').toUpperCase();
      const plain = `PMAL-${seg1}-${seg2}`;
      plainCodes.push(plain);

      const hash = crypto.createHash('sha256').update(plain).digest('hex');
      newItems.push({
        codeHash: hash,
        preview: `PMAL-****-${seg2}`,
        used: false,
      });
    }

    this.recoveryCodes = newItems;
    return plainCodes;
  }

  public verifyAndConsumeRecoveryCode(plainCode: string): boolean {
    if (typeof plainCode !== 'string' || plainCode.length > 64) return false;
    const clean = plainCode.trim().toUpperCase();
    if (!/^PMAL-[A-F0-9]{4}-[A-F0-9]{4}$/.test(clean)) return false;
    const hash = crypto.createHash('sha256').update(clean).digest();
    // Compare fixed-length hashes in constant time; never stop at the first
    // candidate so timing does not reveal which recovery-code slot matched.
    let matched: RecoveryCodeItem | undefined;
    for (const item of this.recoveryCodes) {
      const candidate = Buffer.from(item.codeHash, 'hex');
      const equal = candidate.length === hash.length && crypto.timingSafeEqual(candidate, hash);
      if (equal && !item.used) matched = item;
    }
    if (!matched) return false;
    matched.used = true;
    matched.usedAt = new Date().toISOString();
    return true;
  }

  public getRecoveryCodesStatus(): { total: number; remaining: number; items: { preview: string; used: boolean }[] } {
    return {
      total: this.recoveryCodes.length,
      remaining: this.recoveryCodes.filter((r) => !r.used).length,
      items: this.recoveryCodes.map((r) => ({ preview: r.preview, used: r.used })),
    };
  }

  // ----------------------------------------------------
  // Permissions & AI Privacy Firewall
  // ----------------------------------------------------
  public getPermissions(): SecurityPermissions {
    return { ...this.permissions };
  }

  public updatePermissions(updates: Partial<SecurityPermissions>): SecurityPermissions {
    // Only known, explicitly typed settings may cross this boundary.
    const allowed: Partial<SecurityPermissions> = {};
    const booleanKeys: (keyof SecurityPermissions)[] = [
      'calendarRead',
      'calendarWrite',
      'aiMayCreateTasks',
      'allowCycleDataToAI',
      'allowPersonalDataToAI',
      'allowMarilunaDataToAI',
      'allowFinancialDataToAI',
      'allowWellbeingDataToAI',
    ];
    for (const key of booleanKeys) {
      if (typeof updates[key] === 'boolean') {
        (allowed as any)[key] = updates[key];
      }
    }
    if (updates.activeAiProvider === 'openai-server' || updates.activeAiProvider === 'gemini-server' || updates.activeAiProvider === 'anthropic-server' || updates.activeAiProvider === 'local-rules') {
      allowed.activeAiProvider = updates.activeAiProvider;
    }

    // Immutable non-negotiables: AI always requires confirmation before modifications/destructive actions.
    this.permissions = {
      ...this.permissions,
      ...allowed,
      aiRequiresConfirmationForModifications: true,
      aiRequiresConfirmationForDestructive: true,
    };
    return { ...this.permissions };
  }

  // Server-side privacy firewall filter
  public sanitizeContextForAi(rawContext: any, world?: string): any {
    if (!rawContext || typeof rawContext !== 'object') return rawContext;
    const sanitized = JSON.parse(JSON.stringify(rawContext));
    if (!this.permissions.allowPersonalDataToAI) delete sanitized.homeMovement;

    // Filter every mixed-realm collection using server-owned consent settings.
    // Missing realm metadata is ambiguous and therefore excluded from AI context.
    const collectionKeys = ['calendarEvents', 'projects', 'ideas', 'intentions', 'tasks', 'goals', 'memoryItems'];
    for (const key of collectionKeys) {
      if (!Array.isArray(sanitized[key])) continue;
      sanitized[key] = sanitized[key].filter((item: any) => {
        const realm = item?.realm || item?.world;
        if (realm === 'personal') {
          return this.permissions.allowPersonalDataToAI && (world === 'personal' || world === 'all' || world === 'balanced' || !world);
        }
        if (realm === 'mariluna') {
          return this.permissions.allowMarilunaDataToAI && (world === 'mariluna' || world === 'all' || world === 'balanced');
        }
        return false;
      });
    }

    if (Array.isArray(sanitized.memoryItems)) {
      sanitized.memoryItems = sanitized.memoryItems
        .filter((item: any) => {
          if (!item || !['explicit', 'confirmed'].includes(item.type) || item.status !== 'active') return false;
          if (item.expiresAt !== undefined && item.expiresAt !== null && item.expiresAt !== '') {
            // A supplied expiry must be valid; malformed values must not silently
            // turn a time-limited memory into a permanent one.
            const expiresAt = typeof item.expiresAt === 'string' ? Date.parse(item.expiresAt) : Number.NaN;
            if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) return false;
          }

          const category = String(item.category || '').toLowerCase();
          const content = String(item.content || '').toLowerCase();
          const cycleSensitive = /cycle|cyclus|menstru|luteal|follicular|ovulat/.test(category + ' ' + content);
          const wellbeingSensitive = /health|gezondheid|symptom|medisch|medical|weight|gewicht|lichaam|measurement|meting|nutrition|voeding|diet|calorie|food|meal|eten|koken|body|measurements|medication|medicatie/.test(category + ' ' + content);
          const financialSensitive = /financial|finance|boekhoud|revenue|omzet|price|prijs|cost|kosten|profit|winst|invoice|factuur|expense|uitgave|tax|belasting|btw|rsz|budget/.test(category + ' ' + content);

          if (item.realm === 'personal') {
            if (!this.permissions.allowPersonalDataToAI || !(world === 'personal' || world === 'all' || world === 'balanced' || !world)) return false;
            if (cycleSensitive && !this.permissions.allowCycleDataToAI) return false;
            if (wellbeingSensitive && !this.permissions.allowWellbeingDataToAI) return false;
          } else if (item.realm === 'mariluna') {
            if (!this.permissions.allowMarilunaDataToAI || !(world === 'mariluna' || world === 'all' || world === 'balanced')) return false;
            if (financialSensitive && !this.permissions.allowFinancialDataToAI) return false;
          } else {
            return false;
          }
          return typeof item.content === 'string' && item.content.trim().length > 0;
        })
        .slice(0, 20)
        .map((item: any) => ({
          content: String(item.content).trim().slice(0, 600),
          category: String(item.category || 'General').slice(0, 80),
          realm: item.realm,
          type: item.type,
          confidence: item.confidence,
        }));
    }

    const isAllowedRealmItem = (item: any): boolean => {
      const realm = item?.realm || item?.world;
      if (realm === 'personal') return this.permissions.allowPersonalDataToAI && (world === 'personal' || world === 'all' || world === 'balanced' || !world);
      if (realm === 'mariluna') return this.permissions.allowMarilunaDataToAI && (world === 'mariluna' || world === 'all' || world === 'balanced');
      return false;
    };
    if (sanitized.todayIntention && !isAllowedRealmItem(sanitized.todayIntention)) delete sanitized.todayIntention;
    if (sanitized.activeContextItem && !isAllowedRealmItem(sanitized.activeContextItem)) delete sanitized.activeContextItem;

    // The legacy chat payload sends memory contents as untagged strings.
    // Without realm metadata they cannot be safely partitioned in either domain.
    delete sanitized.memoriesSample;

    // Domain Separation Principle:
    // Treat each realm as an allowlisted view of mixed client payloads.
    // Arrays are filtered by their explicit realm; ambiguous personal payloads are dropped.
    if (world === 'mariluna') {
      if (Array.isArray(sanitized.calendarEvents)) {
        sanitized.calendarEvents = sanitized.calendarEvents.filter((item: any) => item?.realm === 'mariluna');
      }
      if (Array.isArray(sanitized.projects)) {
        sanitized.projects = sanitized.projects.filter((item: any) => item?.realm === 'mariluna');
      }
      if (Array.isArray(sanitized.ideas)) {
        sanitized.ideas = sanitized.ideas.filter((item: any) => item?.realm === 'mariluna');
      }
      if (Array.isArray(sanitized.intentions)) {
        sanitized.intentions = sanitized.intentions.filter((item: any) => item?.realm === 'mariluna');
      }
      if (sanitized.todayIntention?.realm !== 'mariluna') delete sanitized.todayIntention;
      if (sanitized.activeContextItem && sanitized.activeContextItem.realm !== 'mariluna') delete sanitized.activeContextItem;
      // These fields are private/personal by origin or cannot be safely partitioned.
      delete sanitized.memoriesSample;
      delete sanitized.workingHours;
      delete sanitized.preferences;
      delete sanitized.wellbeing;
      delete sanitized.homeMovement;
      delete sanitized.dailyCheckIns;
      delete sanitized.personalRoutines;
      delete sanitized.lifestyle;
      delete sanitized.lifeProfile;
      delete sanitized.health;
      delete sanitized.nutrition;
      delete sanitized.foodPreferences;
      delete sanitized.dietaryNotes;
      delete sanitized.partnerSharedDinners;
      delete sanitized.personalStyle;
      delete sanitized.stylePreferences;
      delete sanitized.cycleProfile;
      delete sanitized.cyclePhase;
      delete sanitized.menstrual;
      delete sanitized.follicular;
      delete sanitized.luteal;
      delete sanitized.ovulatory;
      delete sanitized.currentPhase;
      delete sanitized.symptoms;
      delete sanitized.cycleDay;
      delete sanitized.cyclePhaseConfidence;
      delete sanitized.progressLogs;
      delete sanitized.bodyMeasurements;
      delete sanitized.measurements;
      delete sanitized.bodyComposition;
      delete sanitized.weightKg;
      delete sanitized.movementHistory;
      delete sanitized.currentWeeklyMovement;
      delete sanitized.weeklyMenu;
      delete sanitized.shoppingList;
      delete sanitized.health;
      delete sanitized.lifeProfile;
      delete sanitized.personalRoutines;
      delete sanitized.lifestyle;
      delete sanitized.dailyCheckIns;
      delete sanitized.wellbeing;
      delete sanitized.dailyCheckIns;
      delete sanitized.progressLogs;
      delete sanitized.bodyMeasurements;
      delete sanitized.measurements;
      delete sanitized.bodyComposition;
      delete sanitized.weightKg;
      delete sanitized.movementHistory;
      delete sanitized.currentWeeklyMovement;
      delete sanitized.weeklyMenu;
      delete sanitized.shoppingList;
      if (Array.isArray(sanitized.tasks)) {
        sanitized.tasks = sanitized.tasks.filter((item: any) => item?.realm === 'mariluna');
      }
      if (Array.isArray(sanitized.goals)) {
        sanitized.goals = sanitized.goals.filter((item: any) => item?.realm === 'mariluna');
      }
    } else if (world === 'personal') {
      if (Array.isArray(sanitized.calendarEvents)) {
        sanitized.calendarEvents = sanitized.calendarEvents.filter((item: any) => item?.realm === 'personal');
      }
      if (Array.isArray(sanitized.projects)) {
        sanitized.projects = sanitized.projects.filter((item: any) => item?.realm === 'personal');
      }
      if (Array.isArray(sanitized.ideas)) {
        sanitized.ideas = sanitized.ideas.filter((item: any) => item?.realm === 'personal');
      }
      if (Array.isArray(sanitized.intentions)) {
        sanitized.intentions = sanitized.intentions.filter((item: any) => item?.realm === 'personal');
      }
      if (sanitized.todayIntention?.realm !== 'personal') delete sanitized.todayIntention;
      if (sanitized.activeContextItem && sanitized.activeContextItem.realm !== 'personal') delete sanitized.activeContextItem;
      if (Array.isArray(sanitized.tasks)) {
        sanitized.tasks = sanitized.tasks.filter((item: any) => item?.realm === 'personal');
      }
      if (Array.isArray(sanitized.goals)) {
        sanitized.goals = sanitized.goals.filter((item: any) => item?.realm === 'personal');
      }
      delete sanitized.offerings;
      delete sanitized.marilunaOfferings;
      delete sanitized.contentPlan;
      delete sanitized.marilunaData;
      delete sanitized.marilunaAdmin;
      delete sanitized.marilunaMetrics;
      delete sanitized.marilunaClients;
      delete sanitized.clients;
      delete sanitized.projectsBusiness;
      delete sanitized.instagram;
      delete sanitized.gmail;
      delete sanitized.unreadBusinessInquiriesCount;
    }

    if (world === 'mariluna') {
      delete sanitized.cycleProfile;
      delete sanitized.cyclePhase;
      delete sanitized.menstrual;
      delete sanitized.follicular;
      delete sanitized.luteal;
      delete sanitized.ovulatory;
      delete sanitized.currentPhase;
      delete sanitized.symptoms;
      delete sanitized.cycleDay;
      delete sanitized.cyclePhaseConfidence;
      delete sanitized.personalRoutines;
      delete sanitized.lifestyle;
      delete sanitized.dailyCheckIns;
      delete sanitized.wellbeing;
      delete sanitized.progressLogs;
      delete sanitized.bodyMeasurements;
      delete sanitized.measurements;
      delete sanitized.bodyComposition;
      delete sanitized.weightKg;
      delete sanitized.movementHistory;
      delete sanitized.currentWeeklyMovement;
      delete sanitized.weeklyMenu;
      delete sanitized.shoppingList;
      delete sanitized.personalStyle;
      delete sanitized.nutrition;
      delete sanitized.foodPreferences;
      delete sanitized.dietaryNotes;
      delete sanitized.lifeProfile;
      delete sanitized.health;
      delete sanitized.stylePreferences;
      delete sanitized.partnerSharedDinners;
      if (Array.isArray(sanitized.tasks)) {
        sanitized.tasks = sanitized.tasks.filter((t: any) => t.world !== 'personal' && t.realm !== 'personal');
      }
      if (Array.isArray(sanitized.goals)) {
        sanitized.goals = sanitized.goals.filter((g: any) => g.world !== 'personal' && g.realm !== 'personal');
      }
    }

    // Firewall Rule 1: Cycle data isolation (Never sent to AI unless explicit permission granted)
    if (!this.permissions.allowCycleDataToAI || !this.permissions.allowPersonalDataToAI || world !== 'personal') {
      delete sanitized.cycleProfile;
      delete sanitized.cyclePhase;
      delete sanitized.menstrual;
      delete sanitized.follicular;
      delete sanitized.luteal;
      delete sanitized.ovulatory;
      delete sanitized.currentPhase;
      delete sanitized.symptoms;
      delete sanitized.cycleDay;
      delete sanitized.cyclePhaseConfidence;
      delete sanitized.weekReviews;
      delete sanitized.dailyRituals;
    }

    // Geschat lijfritme (hormoonspiraal, door haarzelf aangeduid): op haar eigen vraag mag Jarvis dit
    // in Privé altijd gebruiken, zonder aparte cyclus-toestemming. Nooit buiten Privé.
    if (!this.permissions.allowPersonalDataToAI || world !== 'personal') {
      delete sanitized.bodyRhythm;
      delete sanitized.wardrobe;
    }

    // Firewall Rule 2: Personal data isolation
    if (!this.permissions.allowPersonalDataToAI) {
      delete sanitized.weekReviews;
      delete sanitized.dailyRituals;
      delete sanitized.workingHours;
      delete sanitized.preferences;
      delete sanitized.lifeProfile;
      delete sanitized.personalStyle;
      delete sanitized.stylePreferences;
      delete sanitized.health;
      delete sanitized.personalRoutines;
      delete sanitized.lifestyle;
      delete sanitized.dailyCheckIns;
      if (Array.isArray(sanitized.tasks)) {
        sanitized.tasks = sanitized.tasks.filter((t: any) => t.world !== 'personal' && t.realm !== 'personal');
      }
      if (Array.isArray(sanitized.goals)) {
        sanitized.goals = sanitized.goals.filter((g: any) => g.world !== 'personal' && g.realm !== 'personal');
      }
    }

    // Firewall Rule 3: Mariluna business isolation
    if (!this.permissions.allowMarilunaDataToAI) {
      delete sanitized.offerings;
      delete sanitized.contentPlan;
      delete sanitized.marilunaData;
      delete sanitized.marilunaAdmin;
      delete sanitized.projectsBusiness;
      delete sanitized.instagram;
      delete sanitized.gmail;
      delete sanitized.unreadBusinessInquiriesCount;
      if (Array.isArray(sanitized.tasks)) {
        sanitized.tasks = sanitized.tasks.filter((t: any) => t.world !== 'mariluna' && t.realm !== 'mariluna');
      }
      if (Array.isArray(sanitized.goals)) {
        sanitized.goals = sanitized.goals.filter((g: any) => g.world !== 'mariluna' && g.realm !== 'mariluna');
      }
    }

    // Firewall Rule 4: Financial data requires its own explicit consent,
    // separate from general Mariluna/business context permission.
    if (!this.permissions.allowFinancialDataToAI) {
      const financialKeys = new Set([
        'financialData', 'financials', 'financialSummary', 'finance', 'finances', 'financeSummary', 'bookkeeping', 'accounting',
        'expenses', 'invoices', 'invoiceNumber', 'amount', 'vatAmount',
        'revenue', 'profit', 'cashFlow', 'balanceSheet', 'bankTransactions',
        'taxRecords', 'socialContributions', 'revenueTargetYear', 'tax', 'vat', 'taxAmount', 'grossRevenue', 'netRevenue', 'profitLoss', 'operatingCosts', 'payments', 'payment',
        'price', 'unitPrice', 'cost', 'costs', 'margin', 'turnover',
      ]);
      const stripFinancialFields = (value: any): any => {
        if (Array.isArray(value)) return value.map(stripFinancialFields);
        if (!value || typeof value !== 'object') return value;
        const result: Record<string, any> = {};
        for (const [key, nested] of Object.entries(value)) {
          if (financialKeys.has(key)) continue;
          result[key] = stripFinancialFields(nested);
        }
        return result;
      };

      const scrubbed = stripFinancialFields(sanitized);
      for (const key of Object.keys(sanitized)) delete sanitized[key];
      Object.assign(sanitized, scrubbed);
      delete sanitized.marilunaAdmin;
      delete sanitized.marilunaFinance;
      delete sanitized.financialSummary;
      delete sanitized.financeSummary;

      const isFinancialMetric = (item: any): boolean => {
        const category = String(item?.category || '').toLowerCase();
        const name = String(item?.name || item?.title || '').toLowerCase();
        return ['revenue', 'expense', 'profit', 'finance', 'financial', 'tax', 'cost'].some((term) =>
          category.includes(term) || name.includes(term)
        ) || /omzet|kosten|winst|belasting|btw|uitgave|factuur|inkomsten/.test(name);
      };
      if (sanitized.marilunaMetrics && typeof sanitized.marilunaMetrics === 'object') {
        delete sanitized.marilunaMetrics.revenueTargetYear;
        if (Array.isArray(sanitized.marilunaMetrics.metrics)) {
          sanitized.marilunaMetrics.metrics = sanitized.marilunaMetrics.metrics.filter((item: any) => !isFinancialMetric(item));
        }
        if (Array.isArray(sanitized.marilunaMetrics.records)) {
          sanitized.marilunaMetrics.records = sanitized.marilunaMetrics.records.filter((item: any) => !isFinancialMetric(item));
        }
      }
      if (Array.isArray(sanitized.metrics)) {
        sanitized.metrics = sanitized.metrics.filter((item: any) => !isFinancialMetric(item));
      }
    }

    // Firewall Rule 5: Wellbeing & body progress data quarantine (Never sent to AI unless explicit permission granted)
    if (!this.permissions.allowWellbeingDataToAI) {
      delete sanitized.dailyCheckIns;
      delete sanitized.wellbeing;
      delete sanitized.progressLogs;
      delete sanitized.bodyMeasurements;
      delete sanitized.measurements;
      delete sanitized.bodyComposition;
      delete sanitized.weightKg;
      delete sanitized.movementHistory;
      delete sanitized.currentWeeklyMovement;
      delete sanitized.weeklyMenu;
      delete sanitized.shoppingList;
      // Nutrition and dietary preferences are private health-adjacent data too.
      delete sanitized.nutrition;
      delete sanitized.foodPreferences;
      delete sanitized.dietaryNotes;
      delete sanitized.partnerSharedDinners;
    }

    return sanitized;
  }
}

export const securityVault = new SecurityVault();

// ----------------------------------------------------
// Middleware Helpers
// ----------------------------------------------------
export function getOrCreateSession(req: Request, res: Response): ActiveSession {
  // The opaque session token is accepted only from the HttpOnly cookie.
  // A caller-controlled header must never act as an alternate session credential.
  const sessionId = req.cookies?.pm_alchemy_session;
  // Preserve a well-formed cookie token across process restarts. A durable
  // session is restored from Supabase by restoreDurableSession/requireAppAuth.
  if (typeof sessionId === 'string' && /^[a-f0-9]{64}$/i.test(sessionId)) {
    const existing = securityVault.getSession(sessionId);
    if (existing) return existing;
    return securityVault.createSession(req, 'unauthenticated', false, sessionId);
  }

  const newSession = securityVault.createSession(req, 'unauthenticated', false);
  res.cookie('pm_alchemy_session', newSession.id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days
  });
  return newSession;
}

/**
 * Rehydrate authenticated sessions from Supabase after a server restart.
 * No session cookie is trusted until its SHA-256 hash resolves to an active,
 * owner-bound database row. Step-up privileges are deliberately not restored.
 */
export async function restoreDurableSession(req: Request, res: Response, next: NextFunction) {
  const cookieToken = req.cookies?.pm_alchemy_session;
  if (typeof cookieToken !== 'string' || !/^[a-f0-9]{64}$/i.test(cookieToken)) return next();
  const existingSession = securityVault.getSession(cookieToken);

  let config;
  try {
    config = readSupabaseServerConfig();
  } catch {
    return res.status(503).json({ error: 'Authentication storage configuration is invalid.' });
  }
  if (!config) return next();

  try {
    const record = await new SupabaseDurableSessionStore(config).findActive(cookieToken);
    if (!record) {
      securityVault.lockApp(cookieToken);
      return next();
    }
    // Verify revocation/expiry on every security-router request, but preserve
    // in-memory step-up and sensitive-unlock windows while the durable session lives.
    if (existingSession?.isAppAuthenticated) return next();

    const session = securityVault.restoreAuthenticatedSession(
      req,
      cookieToken,
      record.authenticated_with,
      record.created_at,
      record.last_activity_at,
      record.expires_at,
    );
    const preferences = await new SupabaseSecurityPreferencesStore(config).load(record.owner_id);
    if (preferences) securityVault.updatePermissions(preferences);
    const timeoutMs = (session.inactivityTimeoutMinutes || DEFAULT_INACTIVITY_MINUTES) * 60 * 1000;
    if (Date.now() - session.lastActivityMs > timeoutMs) securityVault.lockApp(cookieToken);
    return next();
  } catch {
    return res.status(503).json({ error: 'Authentication storage is temporarily unavailable.' });
  }
}

/**
 * Protect AI and private-data endpoints at the server boundary.
 * A client-side lock screen is not an authorization mechanism.
 */
export function requireAiRateLimit(req: Request, res: Response, next: NextFunction) {
  const session = getOrCreateSession(req, res);
  const quota = securityVault.consumeAiRequest(session.id);
  if (!quota.allowed) {
    res.setHeader('Retry-After', String(quota.retryAfterSeconds || 60));
    return res.status(429).json({
      error: 'Jarvis is receiving requests too quickly. Please try again shortly.',
      retryAfterSeconds: quota.retryAfterSeconds || 60,
    });
  }
  return next();
}

export async function requireAppAuth(req: Request, res: Response, next: NextFunction) {
  const session = getOrCreateSession(req, res);
  if (!session.isAppAuthenticated) {
    let config;
    try {
      config = readSupabaseServerConfig();
      if (config) {
        const cookieToken = req.cookies?.pm_alchemy_session;
        if (typeof cookieToken === 'string' && cookieToken === session.id) {
          const record = await new SupabaseDurableSessionStore(config).findActive(cookieToken);
          if (record) {
            securityVault.restoreAuthenticatedSession(
              req, cookieToken, record.authenticated_with,
              record.created_at, record.last_activity_at, record.expires_at,
            );
            const preferences = await new SupabaseSecurityPreferencesStore(config).load(record.owner_id);
            if (preferences) securityVault.updatePermissions(preferences);
          }
        }
      }
    } catch {
      return res.status(503).json({ error: 'Authentication storage is temporarily unavailable.' });
    }
  }
  const activeSession = securityVault.getSession(session.id);
  if (!activeSession?.isAppAuthenticated) {
    return res.status(401).json({ error: 'Application authentication required.', authenticationRequired: true });
  }

  const timeoutMs = (activeSession.inactivityTimeoutMinutes || DEFAULT_INACTIVITY_MINUTES) * 60 * 1000;
  const lastActivity = activeSession.lastActivityMs || 0;
  if (!lastActivity || Date.now() - lastActivity > timeoutMs) {
    securityVault.lockApp(activeSession.id);
    return res.status(401).json({ error: 'Session expired due to inactivity.', authenticationRequired: true });
  }

  let config;
  try {
    config = readSupabaseServerConfig();
  } catch {
    return res.status(503).json({ error: 'Authentication storage configuration is invalid.' });
  }
  if (config) {
    try {
      const cookieToken = req.cookies?.pm_alchemy_session;
      if (!cookieToken || cookieToken !== session.id ||
          !await new SupabaseDurableSessionStore(config).touch(cookieToken)) {
        securityVault.lockApp(session.id);
        return res.status(401).json({ error: 'Durable session is no longer active.', authenticationRequired: true });
      }
    } catch {
      return res.status(503).json({ error: 'Authentication storage is temporarily unavailable.' });
    }
  }

  securityVault.touchActivity(activeSession.id);
  return next();
}

export function requireStepUpAuth(req: Request, res: Response, next: NextFunction) {
  const session = getOrCreateSession(req, res);
  const now = Date.now();
  if (session.stepUpExpiresAt > now) {
    return next();
  }
  return res.status(403).json({
    error: 'Step-up authentication required for critical action.',
    stepUpRequired: true,
    securityLevel: 3,
    requires: ['passkey', 'totp', 'recovery_code'],
  });
}
