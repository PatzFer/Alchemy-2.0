import React, { useState } from 'react';
import { Moon, Sun, Check, X } from 'lucide-react';
import type { DailyCheckIn, EnergyLevel, MoodState, DailyIntention } from '../types';
import { formatSleepDuration } from '../lib/healthUtils';
import { ENERGY_OPTIONS } from '../lib/energyCheckIn';
import { MOOD_OPTIONS, checkInSummary, checkInTip, greeting, localDateKey, sleepMinutesOf } from '../lib/checkIn';

interface Props {
  onClose: () => void;
  onSave: (checkIn: DailyCheckIn) => void;
  existing?: DailyCheckIn;
  todayIntention?: DailyIntention;
  /** Een andere dag dan vandaag (YYYY-MM-DD), om iets achteraf in te vullen. */
  date?: string;
}

const chip = (active: boolean) =>
  `rounded-xl border px-1 py-2 text-center text-[11px] transition cursor-pointer ${
    active
      ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white font-semibold'
      : 'border-[var(--border-subtle)] bg-[var(--surface-2)] text-[var(--text-secondary)] hover:border-[var(--accent-secondary)]'
  }`;

/** De enige check-in van de dag: 20 seconden, slaap, energie, stemming. */
export const CheckInModal: React.FC<Props> = ({ onClose, onSave, existing, todayIntention, date }) => {
  const today = date || localDateKey();
  const isToday = today === localDateKey();
  const [sleepTime, setSleepTime] = useState(existing?.sleepTime || '23:00');
  const [wakeTime, setWakeTime] = useState(existing?.wakeTime || '07:30');
  const [energy, setEnergy] = useState<EnergyLevel | undefined>(existing?.energy);
  const [mood, setMood] = useState<MoodState | undefined>(existing?.mood);
  const [notes, setNotes] = useState(existing?.notes || '');
  const sleep = sleepMinutesOf({ id: '', date: today, energy: 'normal', sleepTime, wakeTime, timestamp: '' });

  const save = () => {
    if (!energy) return;
    onSave({
      ...(existing || {}),
      id: existing?.id || `dci-${today}`,
      date: today,
      energy,
      mood,
      sleepTime,
      wakeTime,
      generalWellbeing: energy === 'high' || energy === 'good' ? 'good' : energy === 'normal' ? 'neutral' : 'tired',
      notes: notes.trim() || undefined,
      timestamp: new Date().toISOString(),
    });
    onClose();
  };

  const timeInput = 'w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-2)] p-2 text-xs font-mono text-[var(--text-primary)]';

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="checkin-title" onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/55 p-4 backdrop-blur-xs">
      <div onClick={(e) => e.stopPropagation()}
        className="relative my-auto w-full max-w-md space-y-5 rounded-3xl border border-[var(--border-strong)] bg-[var(--surface-1)] p-6 text-[var(--text-primary)] shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-secondary)]">Check-in · 20 seconden</p>
            <h2 id="checkin-title" className="font-serif text-2xl">{isToday ? `${greeting()} Patz` : new Date(today + 'T12:00:00').toLocaleDateString('nl-BE', { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
            <p className="text-xs text-[var(--text-secondary)]">{isToday ? 'Hoe sliep je, en hoe zit je erbij?' : 'Vul alsnog in hoe je die nacht sliep en hoe je erbij zat.'}</p>
            {isToday && todayIntention?.title && <p className="pt-1 text-[11px] text-[var(--accent-secondary)]">Je intentie vandaag: "{todayIntention.title}"</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Sluiten" className="shrink-0 rounded-full p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)]">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium">Slaap</span>
            {sleep && <span className="rounded-full bg-[var(--surface-2)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--accent-secondary)]">{formatSleepDuration(sleep)}</span>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-[10px] uppercase text-[var(--text-muted)]">
              <span className="mb-1 flex items-center gap-1"><Moon className="h-3 w-3" /> Naar bed</span>
              <input type="time" value={sleepTime} onChange={(e) => setSleepTime(e.target.value)} className={timeInput} />
            </label>
            <label className="text-[10px] uppercase text-[var(--text-muted)]">
              <span className="mb-1 flex items-center gap-1"><Sun className="h-3 w-3" /> Opgestaan</span>
              <input type="time" value={wakeTime} onChange={(e) => setWakeTime(e.target.value)} className={timeInput} />
            </label>
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium">Energie</p>
          <div className="grid grid-cols-5 gap-1.5">
            {ENERGY_OPTIONS.map((o) => (
              <button key={o.id} type="button" aria-pressed={energy === o.id} onClick={() => setEnergy(o.id)} className={chip(energy === o.id)}>
                <span className="block text-base" aria-hidden="true">{o.emoji}</span>{o.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium">Stemming <span className="font-normal text-[var(--text-muted)]">(mag je overslaan)</span></p>
          <div className="grid grid-cols-3 gap-1.5">
            {MOOD_OPTIONS.map((m) => (
              <button key={m.id} type="button" aria-pressed={mood === m.id} onClick={() => setMood(mood === m.id ? undefined : m.id)} className={chip(mood === m.id)}>
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Nog iets kwijt? (mag leeg)"
          className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3.5 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]" />

        <div className="flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3">
          <button type="button" onClick={onClose} className="rounded-full px-4 py-2 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]">Later</button>
          <button type="button" onClick={save} disabled={!energy}
            className="flex items-center gap-1.5 rounded-full bg-[var(--accent-primary)] px-6 py-2.5 text-xs font-medium text-white disabled:opacity-50">
            <Check className="h-3.5 w-3.5" /> {energy ? 'Opslaan' : 'Kies je energie'}
          </button>
        </div>
      </div>
    </div>
  );
};

/** Kaartje: nog niet ingecheckt → knop; wel → samenvatting + tip. */
export const CheckInCard: React.FC<{ checkIn?: DailyCheckIn; onOpen: () => void; id?: string; showTip?: boolean }> = ({ checkIn, onOpen, id, showTip = true }) => {
  const summary = checkInSummary(checkIn);
  const tip = showTip ? checkInTip(checkIn) : null;
  const emoji = ENERGY_OPTIONS.find((o) => o.id === checkIn?.energy)?.emoji;
  return (
    <section id={id} className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="text-sm font-semibold text-[var(--accent-secondary)]">Hoe zit je erbij?</div>
        {checkIn && <button type="button" onClick={onOpen} className="text-xs text-[var(--text-secondary)] underline-offset-2 hover:underline">Aanpassen</button>}
      </div>
      {checkIn ? (
        <div className="mt-2 space-y-1.5">
          <p className="text-sm text-[var(--text-primary)]">{emoji && <span aria-hidden="true" className="mr-1.5">{emoji}</span>}{summary}</p>
          {tip && <p className="text-sm text-[var(--text-secondary)]">{tip}</p>}
        </div>
      ) : (
        <button type="button" onClick={onOpen}
          className="mt-3 w-full rounded-2xl border border-[var(--accent-primary)]/60 bg-[var(--surface-2)] px-4 py-3 text-left text-sm text-[var(--text-primary)] hover:border-[var(--accent-primary)]">
          Even inchecken <span className="text-[var(--text-muted)]">· slaap, energie, stemming · 20 seconden</span>
        </button>
      )}
    </section>
  );
};
