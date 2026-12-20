import React, { useEffect, useState } from 'react';
import { Bell, BellOff, Moon, Send } from 'lucide-react';
import type { NotificationSettings } from '../../types';
import { PUSH_KIND_OPTIONS, resolvePushKinds, resolvePushMaxPerDay, PushKind } from '../../lib/pushPlanner';
import { disablePhonePush, enablePhonePush, getPhonePushStatus, PhonePushStatus, sendPhonePushTest } from '../../lib/phonePush';

const STATUS_TEXT: Record<PhonePushStatus, string> = {
  on: 'Aan op dit toestel.',
  off: 'Nog uit op dit toestel.',
  blocked: 'Je browser blokkeert meldingen voor Alchemy. Zet ze aan via de instellingen van je browser of telefoon (site-instellingen → Meldingen), en kom dan terug.',
  unsupported: 'Dit toestel of deze browser kan geen meldingen ontvangen. Op een iPhone werkt het pas als je Alchemy op je beginscherm zet (Deel → Zet op beginscherm) en vanaf daar opent.',
  not_configured: 'De server is nog niet klaar voor meldingen. Dat ligt niet aan jou.',
};

interface Props {
  settings: NotificationSettings;
  onChange: (settings: NotificationSettings) => void;
}

export const PhoneNotificationsSettings: React.FC<Props> = ({ settings, onChange }) => {
  const [status, setStatus] = useState<PhonePushStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const kinds = resolvePushKinds(settings);
  const max = resolvePushMaxPerDay(settings);

  useEffect(() => {
    getPhonePushStatus().then(setStatus).catch(() => setStatus('off'));
  }, []);

  const update = (patch: Partial<NotificationSettings>) => {
    const timeZone = settings.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Brussels';
    onChange({ ...settings, timeZone, ...patch });
  };

  const run = async (fn: () => Promise<PhonePushStatus | void>, ok?: string) => {
    setBusy(true);
    setMessage(null);
    try {
      const next = await fn();
      if (next) {
        setStatus(next);
        if (next === 'on') update({ enabled: true, browserPushEnabled: true });
      }
      if (ok) setMessage(ok);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Dat lukte even niet.');
    } finally {
      setBusy(false);
    }
  };

  const toggleKind = (id: PushKind) => update({ pushKinds: { ...kinds, [id]: !kinds[id] } });

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-2)] p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-[var(--accent-secondary)]" />
          <h3 className="font-serif text-lg font-medium text-[var(--text-primary)]">Meldingen op je telefoon</h3>
        </div>
        <p className="text-xs text-[var(--text-secondary)]">
          Ook als de app dicht is. Weinig, op tijd, en nooit om je iets kwalijk te nemen.
        </p>
        <p id="phone-push-status" className="text-sm text-[var(--text-primary)]">{status ? STATUS_TEXT[status] : 'Even kijken…'}</p>
        <div className="flex flex-wrap gap-2">
          {status !== 'on' && status !== 'unsupported' && (
            <button type="button" disabled={busy} onClick={() => run(enablePhonePush, undefined)}
              className="inline-flex items-center gap-2 rounded-full bg-[var(--accent-primary)] px-4 py-2 text-sm text-white disabled:opacity-60">
              <Bell size={15} /> Zet aan op dit toestel
            </button>
          )}
          {status === 'on' && <>
            <button type="button" disabled={busy} onClick={() => run(sendPhonePushTest, 'Verstuurd. Doe de app gerust even dicht: hij komt zo binnen.')}
              className="inline-flex items-center gap-2 rounded-full bg-[var(--accent-primary)] px-4 py-2 text-sm text-white disabled:opacity-60">
              <Send size={15} /> Stuur een testje
            </button>
            <button type="button" disabled={busy} onClick={() => run(disablePhonePush, 'Uit op dit toestel.')}
              className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] px-4 py-2 text-sm disabled:opacity-60">
              <BellOff size={15} /> Uit op dit toestel
            </button>
          </>}
        </div>
        {message && <p className="text-xs text-[var(--text-secondary)]">{message}</p>}
        <label className="flex items-center justify-between gap-3 pt-2 text-sm">
          <span>Alle meldingen even op pauze</span>
          <input type="checkbox" checked={settings.enabled === false} onChange={(e) => update({ enabled: !e.target.checked })} className="accent-[var(--accent-secondary)] w-4 h-4" />
        </label>
      </section>

      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-2)] p-5 space-y-4">
        <div>
          <div className="text-sm font-medium text-[var(--text-primary)]">Hoeveel per dag?</div>
          <div className="mt-2 flex gap-2">
            {[1, 2, 3].map((n) => (
              <button key={n} type="button" aria-pressed={max === n} onClick={() => update({ maxDailyFrequency: n })}
                className={`rounded-full px-4 py-1.5 text-sm border ${max === n ? 'bg-[var(--accent-primary)] text-white border-transparent' : 'border-[var(--border-strong)]'}`}>
                {n}
              </button>
            ))}
          </div>
          <p className="mt-1 text-[11px] text-[var(--text-muted)]">Standaard 2. Minder mag altijd.</p>
        </div>

        <div>
          <div className="flex items-center gap-2 text-sm font-medium text-[var(--text-primary)]"><Moon size={15} /> Stille uren</div>
          <div className="mt-2 grid grid-cols-2 gap-3">
            <label className="text-xs text-[var(--text-secondary)]">Vanaf
              <input type="time" value={settings.quietHoursStart || '21:00'} onChange={(e) => update({ quietHoursStart: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-1)] p-2 text-sm text-[var(--text-primary)]" />
            </label>
            <label className="text-xs text-[var(--text-secondary)]">Tot
              <input type="time" value={settings.quietHoursEnd || '08:30'} onChange={(e) => update({ quietHoursEnd: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-1)] p-2 text-sm text-[var(--text-primary)]" />
            </label>
          </div>
          <p className="mt-1 text-[11px] text-[var(--text-muted)]">Dan is het stil. Echt stil.</p>
        </div>
      </section>

      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-2)] p-5 space-y-2">
        <div className="text-sm font-medium text-[var(--text-primary)]">Waarover mag ik je een seintje geven?</div>
        {PUSH_KIND_OPTIONS.map((o) => (
          <label key={o.id} className="flex items-start justify-between gap-3 rounded-xl bg-[var(--surface-1)] border border-[var(--border-subtle)] p-3 cursor-pointer">
            <span>
              <span className="block text-sm text-[var(--text-primary)]">{o.label}</span>
              <span className="block text-[11px] text-[var(--text-muted)]">{o.hint}</span>
            </span>
            <input type="checkbox" checked={kinds[o.id]} onChange={() => toggleKind(o.id)} className="mt-1 accent-[var(--accent-secondary)] w-4 h-4 shrink-0" />
          </label>
        ))}
        <p className="pt-1 text-[11px] text-[var(--text-muted)]">
          Je cyclus komt nooit in een melding. Die blijft in Privé, ook op je vergrendelscherm.
        </p>
      </section>
    </div>
  );
};
