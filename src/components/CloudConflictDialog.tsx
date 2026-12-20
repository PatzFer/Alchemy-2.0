import React from 'react';
import type { CloudConflict } from '../lib/useCloudSync';

interface Props {
  conflict: CloudConflict;
  onChoose: (choice: 'merge' | 'cloud' | 'device') => void;
}

/** Asked only when this device and the cloud both hold different data. Nothing is overwritten silently. */
export const CloudConflictDialog: React.FC<Props> = ({ conflict, onChoose }) => {
  const when = new Date(conflict.remote.created_at).toLocaleString('nl-BE');
  const first = conflict.reason === 'first_sync_both_have_data';
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="cloud-conflict-title" className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-6 space-y-4 shadow-2xl">
        <h2 id="cloud-conflict-title" className="font-serif text-xl text-[var(--text-primary)]">Welke gegevens wil je houden?</h2>
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
          {first
            ? 'Op dit toestel staan al gegevens, en in je cloudkopie ook.'
            : 'Je hebt hier iets gewijzigd terwijl er op een ander toestel ook iets veranderd is.'}
          {' '}De cloudkopie is van {when}.
        </p>
        <div className="space-y-2">
          <button type="button" onClick={() => onChoose('merge')} className="w-full text-left rounded-xl border border-[var(--accent-secondary)] p-3 hover:bg-[var(--surface-2)]">
            <span className="block text-sm font-medium text-[var(--text-primary)]">Combineer beide (aanbevolen)</span>
            <span className="block text-xs text-[var(--text-secondary)]">Alles wat je op beide toestellen hebt toegevoegd, blijft bewaard.</span>
          </button>
          <button type="button" onClick={() => onChoose('cloud')} className="w-full text-left rounded-xl border border-[var(--border-subtle)] p-3 hover:border-[var(--accent-secondary)]">
            <span className="block text-sm font-medium text-[var(--text-primary)]">Gebruik de cloudkopie</span>
            <span className="block text-xs text-[var(--text-secondary)]">Als je vooral op een ander toestel werkte. Wat hier stond, wordt eerst als reservekopie op dit toestel bewaard.</span>
          </button>
          <button type="button" onClick={() => onChoose('device')} className="w-full text-left rounded-xl border border-[var(--border-subtle)] p-3 hover:border-[var(--accent-secondary)]">
            <span className="block text-sm font-medium text-[var(--text-primary)]">Gebruik wat op dit toestel staat</span>
            <span className="block text-xs text-[var(--text-secondary)]">Dit toestel wordt de nieuwe cloudkopie. Oudere cloudversies blijven nog een tijd bewaard.</span>
          </button>
        </div>
      </div>
    </div>
  );
};
