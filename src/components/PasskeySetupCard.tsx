import React, { FormEvent, useEffect, useState } from 'react';
import { Fingerprint, CheckCircle2 } from 'lucide-react';
import { checkWebAuthnCapability, registerNewPasskey } from '../lib/webauthnClient';

const DEVICE_FLAG = 'alchemy_passkey_device_v1';
const hasDeviceFlag = () => { try { return localStorage.getItem(DEVICE_FLAG) === '1'; } catch { return false; } };

const deviceName = () => {
  const ua = navigator.userAgent;
  return /Android/i.test(ua) ? 'Android-gsm' : /iPhone|iPad/i.test(ua) ? 'iPhone/iPad' : /Mac/i.test(ua) ? 'Mac' : /Windows/i.test(ua) ? 'Windows-computer' : 'Toestel';
};

/** Kaartje in Instellingen: vingerafdruk instellen zonder eerst af te melden. */
export const PasskeySetupCard: React.FC = () => {
  const [capable, setCapable] = useState(false);
  const [done, setDone] = useState(hasDeviceFlag);
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    checkWebAuthnCapability().then((c) => { if (!cancelled) setCapable(c.supported && c.hasPlatformAuthenticator); }).catch(() => {});
    return () => { cancelled = true; };
  }, []);

  if (!capable) return null;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || !password) return;
    setBusy(true);
    setError('');
    try {
      const confirm = await fetch('/api/auth/step-up/password', {
        method: 'POST', credentials: 'same-origin', cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential: password }),
      });
      const confirmed = await confirm.json().catch(() => ({}));
      if (!confirm.ok || !confirmed.success) {
        setError(typeof confirmed.error === 'string' ? confirmed.error : 'Dat wachtwoord klopt niet.');
        return;
      }
      setPassword('');
      const result = await registerNewPasskey(deviceName());
      if (!result.success) {
        setError(/NotAllowed|not allowed|cancel|abort|timed out/i.test(result.error || '')
          ? 'Dat lukte niet of je annuleerde. Probeer het gerust opnieuw.'
          : /vingerafdruk|opnieuw|lukt/i.test(result.error || '') ? result.error! : 'Instellen is niet gelukt. Probeer het later opnieuw.');
        return;
      }
      try { localStorage.setItem(DEVICE_FLAG, '1'); } catch { /* ok */ }
      setDone(true);
      setOpen(false);
    } catch {
      setError('Alchemy is even niet bereikbaar. Probeer het opnieuw.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section id="passkey-card" className="mb-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-2)] p-5 space-y-3">
      <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
        <Fingerprint size={18} className="text-[var(--accent-primary)]" aria-hidden="true" />
        Aanmelden met vingerafdruk
      </div>
      {done ? (
        <p id="passkey-card-done" className="flex items-center gap-2 text-sm text-[var(--text-primary)]">
          <CheckCircle2 size={16} className="text-emerald-300" aria-hidden="true" />
          Ingesteld op dit toestel. Volgende keer is aanmelden één tik.
        </p>
      ) : !open ? (
        <>
          <p className="text-sm text-[var(--text-secondary)]">Nooit meer dat lange wachtwoord typen. Je vingerafdruk blijft op je toestel.</p>
          <button type="button" id="passkey-card-start" onClick={() => setOpen(true)}
            className="rounded-full bg-[var(--accent-primary)] px-4 py-2 text-sm text-white hover:opacity-90">Instellen</button>
        </>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          <label htmlFor="passkey-card-password" className="block text-sm text-[var(--text-primary)]">Bevestig nog één keer met je wachtwoord</label>
          <input id="passkey-card-password" type="password" autoComplete="current-password" value={password} autoFocus
            onChange={(e) => setPassword(e.target.value)} maxLength={1024}
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-1)] px-3 py-2.5 text-sm text-[var(--text-primary)]" />
          {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
          <div className="flex gap-2">
            <button type="submit" id="passkey-card-confirm" disabled={busy || !password}
              className="rounded-full bg-[var(--accent-primary)] px-4 py-2 text-sm text-white disabled:opacity-50">{busy ? 'Even bevestigen…' : 'Verder'}</button>
            <button type="button" onClick={() => { setOpen(false); setError(''); setPassword(''); }}
              className="rounded-full border border-[var(--border-strong)] px-4 py-2 text-sm text-[var(--text-primary)]">Annuleren</button>
          </div>
        </form>
      )}
    </section>
  );
};
