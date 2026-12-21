import React, { useState } from 'react';
import { Moon, Sun, Sparkles, CheckCircle2, Circle } from 'lucide-react';
import type { DailyIntention } from '../../types';
import { cardOf, ritualMoment, ritualNudge, type DailyRitual } from '../../lib/dailyRitual';

interface Props {
  hour: number;
  ritual?: DailyRitual;
  intention?: DailyIntention;
  energy?: number;
  streak: number;
  onDrawCard: () => void;
  onSaveIntention: (text: string) => void;
  onCompleteIntention: () => void;
  onSaveEvening: (line: string, kept?: DailyRitual['intentionKept']) => void;
}

const field = 'w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]';
const KEPT: { id: NonNullable<DailyRitual['intentionKept']>; label: string }[] = [
  { id: 'ja', label: 'Gelukt' },
  { id: 'half', label: 'Half' },
  { id: 'nee', label: 'Niet' },
];

/** Ochtend: kaart + intentie. Avond: één zin. Klein houden. */
export const DailyRitualCard: React.FC<Props> = ({ hour, ritual, intention, energy, streak, onDrawCard, onSaveIntention, onCompleteIntention, onSaveEvening }) => {
  const [text, setText] = useState('');
  const [line, setLine] = useState('');
  const [kept, setKept] = useState<DailyRitual['intentionKept']>(intention?.completed ? 'ja' : undefined);
  const moment = ritualMoment(hour);
  const card = cardOf(ritual?.card);
  const nudge = ritualNudge({ hour, intention, ritual, energy });
  const eveningDone = !!ritual?.eveningAt;

  return (
    <section id="today-ritual" className="space-y-4 rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-medium text-[var(--accent-secondary)]">
          {moment === 'evening' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          Dagritueel
        </h3>
        {streak >= 2 && <span className="text-[11px] text-[var(--text-secondary)]">{streak} dagen op rij</span>}
      </div>

      {/* Kaart van de dag */}
      {card ? (
        <div id="ritual-card" className="flex gap-3 rounded-2xl bg-[var(--surface-2)] p-3">
          <div className="flex h-16 w-11 shrink-0 flex-col items-center justify-center rounded-lg border border-[var(--accent-secondary)]/60 text-[var(--accent-secondary)]">
            <span className="font-serif text-lg leading-none">{card.n}</span>
            <Sparkles className="mt-1 h-3 w-3" />
          </div>
          <div className="min-w-0">
            <p className="font-serif text-base text-[var(--text-primary)]">{card.name} <span className="text-xs text-[var(--text-secondary)]">· {card.keyword}</span></p>
            <p className="mt-0.5 text-sm text-[var(--text-secondary)]">{card.today}</p>
          </div>
        </div>
      ) : (
        <button type="button" id="ritual-draw" onClick={onDrawCard}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--accent-secondary)]/70 px-4 py-4 text-sm text-[var(--text-primary)] hover:bg-[var(--surface-2)]">
          <Sparkles className="h-4 w-4 text-[var(--accent-secondary)]" /> Trek je kaart van de dag
        </button>
      )}

      {/* Intentie */}
      {intention ? (
        <div className="space-y-1.5">
          <button type="button" id="ritual-intention-done" onClick={() => !intention.completed && onCompleteIntention()}
            aria-pressed={intention.completed}
            className="flex w-full items-start gap-2 text-left text-sm">
            {intention.completed ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" /> : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-secondary)]" />}
            <span className={intention.completed ? 'text-[var(--text-secondary)] line-through' : 'text-[var(--text-primary)]'}>
              <span className="text-[var(--text-secondary)]">Intentie: </span>{intention.title}
            </span>
          </button>
          {nudge && <p id="ritual-nudge" className="pl-6 text-xs text-[var(--accent-secondary)]">{nudge}</p>}
        </div>
      ) : moment !== 'evening' ? (
        <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) { onSaveIntention(text.trim()); setText(''); } }} className="flex gap-2">
          <input id="ritual-intention" value={text} onChange={(e) => setText(e.target.value)} maxLength={120}
            placeholder="Eén zin: vandaag wil ik…" aria-label="Je intentie voor vandaag" className={field} />
          <button type="submit" disabled={!text.trim()} className="shrink-0 rounded-xl bg-[var(--accent-primary)] px-3 text-xs font-medium text-white disabled:opacity-40">Bewaar</button>
        </form>
      ) : null}

      {/* Avond */}
      {moment === 'evening' && (
        eveningDone ? (
          <div className="border-t border-[var(--border-subtle)] pt-3 text-sm">
            <p className="text-[var(--text-secondary)]">Vanavond: <span className="text-[var(--text-primary)]">{ritual?.eveningLine || '—'}</span></p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">Genoteerd. Leg je gsm maar weg.</p>
          </div>
        ) : (
          <form id="ritual-evening" onSubmit={(e) => { e.preventDefault(); onSaveEvening(line.trim(), kept); setLine(''); }} className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
            <p className="text-xs text-[var(--text-secondary)]">Hoe was je dag, in één zin?</p>
            <input value={line} onChange={(e) => setLine(e.target.value)} maxLength={160} placeholder="Bv. 'Moe maar tevreden, de wandeling deed deugd'" aria-label="Je dag in één zin" className={field} />
            {intention && (
              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-[var(--text-secondary)]">Intentie:</span>
                {KEPT.map((k) => (
                  <button key={k.id} type="button" onClick={() => setKept(k.id)} aria-pressed={kept === k.id}
                    className={`rounded-full border px-2.5 py-1 ${kept === k.id ? 'border-[var(--accent-secondary)] bg-[var(--surface-2)] text-[var(--text-primary)]' : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'}`}>
                    {k.label}
                  </button>
                ))}
              </div>
            )}
            <div className="flex justify-end">
              <button type="submit" disabled={!line.trim() && !kept} className="rounded-xl bg-[var(--accent-primary)] px-4 py-1.5 text-xs font-medium text-white disabled:opacity-40">Bewaar</button>
            </div>
          </form>
        )
      )}
    </section>
  );
};
