import React from 'react';
import { X, Shirt } from 'lucide-react';
import { garmentJob, useGarmentJob } from '../../lib/garmentCheckJob';

const VERDICT: Record<string, string> = { JA: 'Ja', TWIJFEL: 'Twijfel', NEE: 'Nee' };

/** Seintje als de kledingcheck klaar is terwijl je ergens anders in de app zit. */
export const GarmentCheckToast: React.FC<{ onOpen: () => void }> = ({ onOpen }) => {
  const job = useGarmentJob();
  if (!job || job.seen || (job.status !== 'done' && job.status !== 'failed')) return null;
  const done = job.status === 'done';
  return (
    <div id="garment-toast" role="status" className="fixed inset-x-4 bottom-36 z-40 mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-[var(--accent-secondary)] bg-[var(--surface-raised,var(--surface-1))] p-3 shadow-2xl lg:bottom-6">
      {job.thumb ? <img src={job.thumb} alt="" className="h-12 w-10 shrink-0 rounded-lg object-cover" /> : <Shirt className="h-6 w-6 shrink-0 text-[var(--accent-secondary)]" />}
      <button type="button" onClick={() => { garmentJob.markSeen(); onOpen(); }} className="min-w-0 flex-1 text-left">
        <p className="text-sm text-[var(--text-primary)]">
          {done ? <>Jarvis heeft je kledingstuk bekeken: <strong>{VERDICT[job.result?.verdict ?? ''] ?? 'klaar'}</strong></> : 'De kledingcheck lukte niet.'}
        </p>
        <p className="text-xs text-[var(--accent-secondary)] underline">{done ? 'Bekijk waarom' : 'Bekijk en probeer opnieuw'}</p>
      </button>
      <button type="button" aria-label="Sluiten" onClick={() => garmentJob.markSeen()} className="shrink-0 rounded-full p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"><X className="h-4 w-4" /></button>
    </div>
  );
};
