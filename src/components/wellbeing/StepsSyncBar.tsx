import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { listDevices, runSyncNow, timeAgoNl } from '../../lib/healthConnectClient';

/** "Nu bijwerken" onder de weekgrafiek, en eerlijk wanneer je gsm laatst iets stuurde. */
export const StepsSyncBar: React.FC = () => {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [lastSeen, setLastSeen] = useState<string | null | undefined>(undefined);

  const loadDevice = async () => {
    try {
      const devices = await listDevices();
      const latest = devices.map((d) => d.lastSeenAt).filter(Boolean).sort().pop();
      setLastSeen(latest ?? null);
    } catch {
      setLastSeen(undefined);
    }
  };
  useEffect(() => { loadDevice(); }, []);

  const refresh = async () => {
    setBusy(true);
    setMessage(await runSyncNow());
    await loadDevice();
    setBusy(false);
  };

  const stale = lastSeen ? Date.now() - Date.parse(lastSeen) > 6 * 60 * 60 * 1000 : false;
  return (
    <div id="steps-sync" className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-[#6B6258]">
      <button type="button" id="steps-sync-now" onClick={refresh} disabled={busy}
        className="inline-flex items-center gap-1.5 rounded-full border border-[#DDD4C5] bg-[#F8F5EE] px-3 py-1.5 font-medium text-[#2C2825] disabled:opacity-60 cursor-pointer">
        <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} /> Nu bijwerken
      </button>
      {lastSeen !== undefined && (
        <span id="steps-last-seen">{lastSeen ? `Je gsm stuurde laatst ${timeAgoNl(lastSeen)}.` : 'Je gsm is nog niet gekoppeld.'}</span>
      )}
      {message && <span className="w-full">{message}</span>}
      {stale && (
        <span id="steps-stale" className="w-full text-[#9A6B3F]">
          Je gsm stuurt al even niks. Open het appje <strong>Alchemy Gezondheid</strong> op je gsm en tik daar op <strong>Nu bijwerken</strong>. Gebeurt dit vaker? Zet op je gsm bij Instellingen → Apps → Alchemy Gezondheid → Batterij de keuze op <strong>Onbeperkt</strong>, dan mag hij op de achtergrond blijven werken.
        </span>
      )}
    </div>
  );
};
