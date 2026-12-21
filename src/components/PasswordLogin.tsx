import React, { FormEvent, useEffect, useState } from 'react';
import { Fingerprint } from 'lucide-react';
import { authenticateWithPasskey, checkWebAuthnCapability, registerNewPasskey } from '../lib/webauthnClient';

interface PasswordLoginProps {
  passwordLoginEnabled: boolean;
  /** Er staat minstens één vingerafdruk (passkey) op de server. */
  passkeyAvailable?: boolean;
  onAuthenticated: () => void;
}

const DEVICE_FLAG = 'alchemy_passkey_device_v1';
const OFFER_DISMISSED = 'alchemy_passkey_offer_dismissed_v1';
const REOFFER_MS = 14 * 24 * 60 * 60 * 1000;
const offerSnoozed = () => {
  try {
    const at = Number(localStorage.getItem(OFFER_DISMISSED));
    return Number.isFinite(at) && at > 0 && Date.now() - at < REOFFER_MS;
  } catch { return false; }
};
const readFlag = (key: string) => { try { return localStorage.getItem(key) === '1'; } catch { return false; } };
const setFlag = (key: string) => { try { localStorage.setItem(key, '1'); } catch { /* ok */ } };

const friendlyPasskeyError = (raw?: string) => {
  const msg = raw || '';
  if (/NotAllowed|not allowed|cancel|abort|timed out/i.test(msg)) return 'Dat lukte niet of je annuleerde. Probeer opnieuw, of gebruik je wachtwoord.';
  if (/nieuw.*tab|iframe|new browser tab/i.test(msg)) return 'Open Alchemy in een gewoon browservenster om je vingerafdruk te gebruiken.';
  // Server-meldingen zijn in het Nederlands; Engelse technische meldingen tonen we niet.
  return /vingerafdruk|wachtwoord|opnieuw|lukt|sessie/i.test(msg) ? msg : 'Aanmelden met vingerafdruk is niet gelukt. Gebruik even je wachtwoord.';
};

export const PasswordLogin: React.FC<PasswordLoginProps> = ({ passwordLoginEnabled, passkeyAvailable = false, onAuthenticated }) => {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [biometrics, setBiometrics] = useState(false);
  const [offerSetup, setOfferSetup] = useState(false);

  useEffect(() => {
    let cancelled = false;
    checkWebAuthnCapability()
      .then((cap) => { if (!cancelled) setBiometrics(cap.supported && cap.hasPlatformAuthenticator); })
      .catch(() => { /* geen vingerafdruk, gewoon wachtwoord */ });
    return () => { cancelled = true; };
  }, []);

  const showPasskeyButton = biometrics && passkeyAvailable;

  const handlePasskey = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await authenticateWithPasskey();
      if (!result.success) {
        setError(friendlyPasskeyError(result.error));
        return;
      }
      setFlag(DEVICE_FLAG);
      onAuthenticated();
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!password || busy) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/auth/unlock-app', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ method: 'password', credential: password }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) {
        setError(typeof result.error === 'string' ? result.error : 'Aanmelden is niet gelukt. Controleer je wachtwoord.');
        return;
      }
      setPassword('');
      // Eén keer vragen of ze de vingerafdruk wil instellen op dit toestel.
      if (biometrics && !readFlag(DEVICE_FLAG) && !offerSnoozed()) {
        setOfferSetup(true);
        return;
      }
      onAuthenticated();
    } catch {
      setError('Alchemy is momenteel niet bereikbaar. Controleer je verbinding en probeer opnieuw.');
    } finally {
      setBusy(false);
    }
  };

  const handleSetup = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const ua = navigator.userAgent;
      const device = /Android/i.test(ua) ? 'Android-gsm' : /iPhone|iPad/i.test(ua) ? 'iPhone/iPad' : /Mac/i.test(ua) ? 'Mac' : /Windows/i.test(ua) ? 'Windows-computer' : 'Toestel';
      const result = await registerNewPasskey(device);
      if (!result.success) {
        setError(friendlyPasskeyError(result.error));
        return;
      }
      setFlag(DEVICE_FLAG);
      onAuthenticated();
    } finally {
      setBusy(false);
    }
  };

  const skipSetup = () => {
    try { localStorage.setItem(OFFER_DISMISSED, String(Date.now())); } catch { /* ok */ }
    onAuthenticated();
  };

  const card = (children: React.ReactNode) => (
    <main className="min-h-screen flex items-center justify-center bg-[var(--app-bg)] text-[var(--text-primary)] px-5 py-10">
      <section className="w-full max-w-md rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-7 sm:p-9 shadow-xl">
        <div className="text-center mb-8">
          <div className="font-serif tracking-[0.35em] text-sm mb-5 opacity-80">P&M</div>
          <h1 className="font-serif text-3xl tracking-wide">Alchemy</h1>
          <p className="text-sm opacity-70 mt-3">Jouw persoonlijke ruimte. Veilig en alleen toegankelijk voor jou.</p>
        </div>
        {children}
        <p className="text-center text-xs opacity-50 mt-8">Private by design · P&M Alchemy</p>
      </section>
    </main>
  );

  if (offerSetup) {
    return card(
      <div id="passkey-offer" className="space-y-4 text-center">
        <Fingerprint size={40} className="mx-auto text-[var(--accent-primary)]" aria-hidden="true" />
        <h2 className="font-serif text-xl">Volgende keer sneller?</h2>
        <p className="text-sm text-[var(--text-secondary)]">Gebruik je vingerafdruk of gezicht in plaats van dat lange wachtwoord. Je vingerafdruk blijft op je toestel; Alchemy krijgt hem nooit te zien.</p>
        {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
        <button type="button" id="passkey-setup" onClick={handleSetup} disabled={busy}
          className="w-full rounded-xl px-4 py-3 font-medium bg-[var(--accent-primary)] text-white disabled:opacity-50">
          {busy ? 'Even bevestigen…' : 'Ja, vingerafdruk instellen'}
        </button>
        <button type="button" id="passkey-skip" onClick={skipSetup} disabled={busy}
          className="w-full rounded-xl px-4 py-3 text-sm border border-[var(--border-strong)] text-[var(--text-primary)]">
          Nu niet
        </button>
        <p className="text-xs text-[var(--text-secondary)]">Nu niet? Dan vraag ik het over twee weken nog eens.</p>
      </div>,
    );
  }

  return card(
    passwordLoginEnabled ? (
      <div className="space-y-5">
        {showPasskeyButton && (
          <>
            <button type="button" id="passkey-login" onClick={handlePasskey} disabled={busy}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 font-medium bg-[var(--accent-primary)] text-white disabled:opacity-50">
              <Fingerprint size={20} aria-hidden="true" />
              {busy ? 'Even bevestigen…' : 'Aanmelden met vingerafdruk'}
            </button>
            <div className="flex items-center gap-3 text-xs text-[var(--text-secondary)]">
              <span className="h-px flex-1 bg-[var(--border-subtle)]" />of met je wachtwoord<span className="h-px flex-1 bg-[var(--border-subtle)]" />
            </div>
          </>
        )}
        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label htmlFor="alchemy-password" className="block text-sm font-medium mb-2">Persoonlijk wachtwoord</label>
            <input
              id="alchemy-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              maxLength={1024}
              autoFocus={!showPasskeyButton}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--app-bg)] px-4 py-3 text-base outline-none focus:ring-2 focus:ring-[var(--accent)]"
              placeholder="Voer je wachtwoord in"
            />
          </div>
          {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
          <button type="submit" disabled={busy || !password} className="w-full rounded-xl px-4 py-3 font-medium bg-[var(--text-primary)] text-[var(--app-bg)] disabled:opacity-50 transition">
            {busy ? 'Bezig met aanmelden…' : 'Alchemy openen'}
          </button>
        </form>
      </div>
    ) : (
      <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm leading-relaxed">
        <p className="font-semibold mb-2">Eerste toegang moet nog worden ingesteld</p>
        <p>Voeg in Render bij Environment de geheime variabele <code>ALCHEMY_APP_PASSWORD</code> toe. Gebruik een uniek wachtwoord van minstens 14 tekens. Daarna kan Alchemy veilig worden geopend.</p>
      </div>
    ),
  );
};
