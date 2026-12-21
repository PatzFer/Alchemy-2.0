import React, { useEffect, useState } from 'react';
import { Smartphone, Download, Loader2, Unlink, RefreshCw, Check } from 'lucide-react';
import type { HealthConnectIntegration } from '../../types';
import { APK_URL, listDevices, revokeDevice, startPairing, timeAgoNl, type HealthDevice } from '../../lib/healthConnectClient';

interface Props {
  healthConnect?: HealthConnectIntegration;
  onSyncNow: () => Promise<string>;
}

/** Telefoon koppelen: je weegschaal, stappen en trainingen komen dan vanzelf binnen. */
export const HealthConnectCard: React.FC<Props> = ({ healthConnect, onSyncNow }) => {
  const [devices, setDevices] = useState<HealthDevice[] | null>(null);
  const [pair, setPair] = useState<{ code: string; expiresAt: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());

  const load = () => listDevices().then(setDevices).catch((e) => { setDevices([]); setError(e instanceof Error ? e.message : null); });
  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (!pair) return;
    const t = setInterval(() => {
      setNow(Date.now());
      if (Date.parse(pair.expiresAt) < Date.now()) setPair(null);
    }, 1000);
    // Zodra het appje gekoppeld is, verschijnt het toestel hier.
    const poll = setInterval(() => listDevices().then((d) => {
      setDevices((old) => {
        if (old && d.length > old.length) setPair(null);
        return d;
      });
    }).catch(() => {}), 5000);
    return () => { clearInterval(t); clearInterval(poll); };
  }, [pair]);

  const makeCode = async () => {
    setBusy(true);
    setError(null);
    try {
      setPair(await startPairing());
      setNow(Date.now());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Kon geen code maken.');
    } finally {
      setBusy(false);
    }
  };

  const unlink = async (id: string) => {
    try {
      await revokeDevice(id);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ontkoppelen lukte niet.');
    }
  };

  const syncNow = async () => {
    setBusy(true);
    setNote(null);
    try {
      setNote(await onSyncNow());
    } finally {
      setBusy(false);
    }
  };

  const linked = (devices?.length ?? 0) > 0;
  const secondsLeft = pair ? Math.max(0, Math.round((Date.parse(pair.expiresAt) - now) / 1000)) : 0;

  return (
    <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-4">
      <div className="flex items-start gap-3">
        <Smartphone className="w-5 h-5 text-[var(--accent-secondary)] shrink-0 mt-0.5" />
        <div className="space-y-1">
          <h3 className="font-serif text-lg text-[var(--text-primary)]">Automatisch via je telefoon</h3>
          <p className="text-sm text-[var(--text-secondary)]">
            {linked
              ? `Je weegschaal (Renpho), stappen en trainingen komen vanzelf binnen via Health Connect. Laatst binnengekomen: ${timeAgoNl(healthConnect?.lastSync)}.`
              : 'Met het kleine Alchemy Gezondheid-appje komen je Renpho-wegingen, stappen en trainingen vanzelf hier. Geen screenshots meer.'}
          </p>
          {linked && healthConnect?.todaySteps !== undefined && (
            <p className="text-[11px] text-[var(--text-muted)]">Vandaag: {healthConnect.todaySteps.toLocaleString('nl-BE')} stappen</p>
          )}
        </div>
      </div>

      {devices === null && <p className="text-xs text-[var(--text-muted)] inline-flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Even kijken…</p>}

      {linked && (
        <div className="space-y-2">
          {devices!.map((d) => (
            <div key={d.id} className="flex items-center gap-3 rounded-xl bg-[var(--surface-2)] px-3 py-2">
              <Check className="w-4 h-4 text-emerald-300" />
              <div className="flex-1 min-w-0">
                <p className="text-sm text-[var(--text-primary)] truncate">{d.label}</p>
                <p className="text-[11px] text-[var(--text-muted)]">Laatst gezien: {timeAgoNl(d.lastSeenAt)}</p>
              </div>
              <button type="button" onClick={() => unlink(d.id)} className="text-[11px] text-[var(--text-muted)] hover:text-rose-300 inline-flex items-center gap-1">
                <Unlink className="w-3.5 h-3.5" /> Ontkoppelen
              </button>
            </div>
          ))}
          <button type="button" disabled={busy} onClick={syncNow} className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] inline-flex items-center gap-1.5 disabled:opacity-60">
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />} Nu ophalen
          </button>
          {note && <p className="text-xs text-emerald-300">{note}</p>}
        </div>
      )}

      {devices !== null && !linked && (
        <ol className="space-y-3 text-sm text-[var(--text-secondary)]">
          <li className="space-y-2">
            <p><span className="text-[var(--text-primary)] font-medium">1. Appje installeren</span> (op je Android-telefoon)</p>
            <a href={APK_URL} download className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--accent-primary)] text-white text-xs font-medium">
              <Download className="w-3.5 h-3.5" /> Alchemy Gezondheid downloaden
            </a>
            <p className="text-[11px] text-[var(--text-muted)]">Open het bestand na het downloaden. Vraagt je telefoon of je "onbekende apps" mag installeren? Kies "Toestaan" voor Chrome. Het appje staat niet in de Play Store, het is alleen voor jou.</p>
          </li>
          <li className="space-y-2">
            <p><span className="text-[var(--text-primary)] font-medium">2. Koppelen</span>: maak een code en typ die in het appje.</p>
            {pair ? (
              <div className="rounded-xl border border-[var(--accent-secondary)] p-3 text-center space-y-1">
                <p className="font-mono text-2xl tracking-[0.25em] text-[var(--text-primary)]">{pair.code}</p>
                <p className="text-[11px] text-[var(--text-muted)]">Nog {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')} geldig · één keer bruikbaar</p>
              </div>
            ) : (
              <button type="button" disabled={busy} onClick={makeCode} className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-2)] text-xs text-[var(--text-primary)] inline-flex items-center gap-1.5 disabled:opacity-60">
                {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Telefoon koppelen
              </button>
            )}
          </li>
          <li>
            <p><span className="text-[var(--text-primary)] font-medium">3. Toegang geven</span> in het appje, en in de Renpho Health-app bij Ik → Apps → Health Connect alles aanzetten.</p>
          </li>
        </ol>
      )}

      {error && <p className="text-sm text-rose-300">{error}</p>}
      <p className="text-[10px] text-[var(--text-muted)]">
        Het appje leest alleen weegschaal, stappen en trainingen. Geen hartslag, slaap, cyclus of medicatie. Alles gaat versleuteld naar jouw Privé, nooit naar Mariluna.
      </p>
    </section>
  );
};
