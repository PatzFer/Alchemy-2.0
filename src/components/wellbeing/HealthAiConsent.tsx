import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';

/** De server antwoordt dit als Jarvis je gezondheidscijfers nog niet mag lezen. */
export const isHealthConsentError = (message?: string | null) => Boolean(message && /gezondheidsgegevens nog niet/.test(message));

/**
 * Toestemming voor Jarvis om je screenshots van weegschaal en metingen te lezen.
 * Gevoelig, dus de server vraagt eerst je wachtwoord. Uitzetten kan altijd bij Instellingen.
 */
export const HealthAiConsent: React.FC<{ onAllowed: () => void; permissions?: Record<string, boolean>; title?: string; detail?: string }> = ({
  onAllowed,
  permissions = { allowPersonalDataToAI: true, allowWellbeingDataToAI: true },
  title = 'Jarvis mag je screenshots van weegschaal en metingen nog niet lezen. Wil je dat toelaten?',
  detail = 'De screenshot gaat enkel naar Jarvis om de cijfers te lezen en wordt niet bewaard. Voor de zekerheid vraag ik even je wachtwoord.',
}) => {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const allow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password || busy) return;
    setBusy(true);
    setError('');
    try {
      const step = await fetch('/api/auth/step-up/password', {
        method: 'POST', credentials: 'same-origin', cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential: password }),
      });
      const stepResult = await step.json().catch(() => ({}));
      if (!step.ok || !stepResult.success) throw new Error(typeof stepResult.error === 'string' ? stepResult.error : 'Dat wachtwoord klopt niet.');
      setPassword('');
      const res = await fetch('/api/security/permissions', {
        method: 'PUT', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(permissions),
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok || !result.success) throw new Error(typeof result.error === 'string' ? result.error : 'De toestemming kon niet bewaard worden.');
      onAllowed();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Dat lukte niet.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form id="health-ai-consent" onSubmit={allow} className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-2)] p-3 text-xs text-[var(--text-secondary)]">
      <p className="flex items-start gap-2 text-[var(--text-primary)]"><ShieldCheck className="h-4 w-4 shrink-0 text-[var(--accent-secondary)]" />
        {title}</p>
      <p>{detail}</p>
      <div className="flex gap-2">
        <input id="health-ai-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)}
          placeholder="Je Alchemy-wachtwoord" className="min-w-0 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-1)] px-3 py-2 text-xs text-[var(--text-primary)]" />
        <button type="submit" id="health-ai-allow" disabled={busy || !password}
          className="rounded-lg bg-[var(--accent-secondary)] px-3 py-2 text-xs font-semibold text-[#1E1B1F] disabled:opacity-60">{busy ? 'Even…' : 'Ja, toelaten'}</button>
      </div>
      {error && <p className="text-[#C97A8A]">{error}</p>}
    </form>
  );
};
