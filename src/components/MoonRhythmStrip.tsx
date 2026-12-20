import React from 'react';
import { getMoonPhase, getMoonPhaseForDateString, getUpcomingMoonEvents, MOON_THEMES } from '../lib/moonPhase';

export interface CycleHint {
  /** Phase name only, e.g. 'Folliculaire fase'. */
  title: string;
  /** Short planning focus for that phase. */
  focus: string;
}

const formatDay = (value: string) => {
  const [y, m, d] = value.split('-').map(Number);
  return new Intl.DateTimeFormat('nl-BE', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(y, m - 1, d, 12));
};

/** Current moon phase plus the next new and full moon, as a calm planning rhythm. */
export const MoonRhythmStrip: React.FC<{ title?: string; cycleHint?: CycleHint }> = ({ title = 'Maanritme', cycleHint }) => {
  const moon = getMoonPhase();
  const next = getUpcomingMoonEvents();
  const nextNew = getMoonPhaseForDateString(next.newMoon);
  const nextFull = getMoonPhaseForDateString(next.fullMoon);
  const events = [
    { date: next.newMoon, label: 'Nieuwe maan', emoji: nextNew?.emoji || '🌑', theme: MOON_THEMES.new },
    { date: next.fullMoon, label: 'Volle maan', emoji: nextFull?.emoji || '🌕', theme: MOON_THEMES.full },
  ].sort((a, b) => a.date.localeCompare(b.date));

  return (
    <section id="moon-rhythm" className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4 space-y-3">
      <div className="flex items-start gap-3">
        <span className="text-2xl leading-none" aria-hidden="true">{moon.emoji}</span>
        <div className="min-w-0">
          <div className="text-[10px] uppercase tracking-widest text-[var(--accent-secondary)] font-semibold">{title}</div>
          <p className="text-sm text-[var(--text-primary)]">
            <strong className="font-medium">{moon.name}</strong> · {moon.theme}
          </p>
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {events.map((e) => (
          <div key={e.label} className="rounded-xl bg-[var(--surface-2)] px-3 py-2 text-xs">
            <span className="mr-1" aria-hidden="true">{e.emoji}</span>
            <strong className="font-medium text-[var(--text-primary)]">{e.label}</strong>
            <span className="text-[var(--text-secondary)]"> · {formatDay(e.date)}</span>
            <p className="mt-0.5 text-[var(--text-muted)]">{e.theme}</p>
          </div>
        ))}
      </div>
      {cycleHint && (
        <p className="text-xs text-[var(--text-secondary)] border-t border-[var(--border-subtle)] pt-2">
          <strong className="font-medium text-[var(--text-primary)]">Jouw energie:</strong> {cycleHint.title} · {cycleHint.focus}
        </p>
      )}
      <p className="text-[10px] text-[var(--text-muted)]">Benaderde maanstand, als natuurlijk ritme om mee te plannen, geen vaste regel.</p>
    </section>
  );
};
