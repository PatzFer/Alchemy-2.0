import React, { useState } from 'react';
import { Moon } from 'lucide-react';
import type { WellbeingState } from '../../types';
import { SIGN_GROUPS, daysUntil, estimateRhythm, periodStarts, phaseSegments, setPeriodFeel, toggleSign, upcomingPhases, type RhythmPhaseId } from '../../lib/bodyRhythm';
import { getAstronomicalMoonPhase } from '../../lib/celestialUtils';
import { formatDateNl } from '../../lib/styleGuide';

interface Props {
  wellbeing: WellbeingState;
  today: string;
  onUpdateWellbeing: (updater: (prev: WellbeingState) => WellbeingState) => void;
}

const chip = (on: boolean) => `rounded-full border px-3 py-1.5 text-xs ${on ? 'border-[var(--accent-secondary)] bg-[var(--surface-2)] text-[var(--text-primary)]' : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'}`;
const PHASE_COLOUR: Record<RhythmPhaseId, string> = { menstrual: '#A9677C', follicular: '#E3CDB8', ovulation: '#E8B4A0', luteal: '#CF9A94', premenstrual: '#B98A9A' };
const shift = (d: string, n: number) => { const [y, m, dd] = d.split('-').map(Number); return new Date(Date.UTC(y, m - 1, dd + n)).toISOString().slice(0, 10); };

/** Geschat lijfritme met een hormoonspiraal: jij duidt aan wanneer het als je regels voelt. */
export const BodyRhythmCard: React.FC<Props> = ({ wellbeing, today, onUpdateWellbeing }) => {
  const [day, setDay] = useState(today);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const state = wellbeing.bodyRhythm;
  const est = estimateRhythm(state, today);
  const entry = (state?.days || []).find((d) => d.date === day);
  const moon = getAstronomicalMoonPhase(new Date());
  const starts = periodStarts(state);


  const update = (fn: (s: WellbeingState['bodyRhythm']) => WellbeingState['bodyRhythm']) =>
    onUpdateWellbeing((prev) => ({ ...prev, bodyRhythm: fn(prev.bodyRhythm) }));

  return (
    <section id="body-rhythm" className="space-y-4 rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5">
      <div>
        <h3 className="flex items-center gap-2 font-serif text-lg text-[var(--text-primary)]"><Moon className="h-4 w-4 text-[var(--accent-secondary)]" /> Je lijfritme <span className="text-xs font-sans text-[var(--text-secondary)]">(geschat)</span></h3>
        <p className="text-xs text-[var(--text-secondary)]">Door je spiraal bloed je niet, maar je lijf heeft vaak nog een ritme. Duid aan wanneer het voelt als je regels, dan rekent de app vanaf daar.</p>
      </div>

      {est ? (
        <div id="rhythm-estimate" className="space-y-2 rounded-2xl bg-[var(--surface-2)] p-4 text-sm">
          <div className="mb-3 space-y-1.5">
            <div className="relative flex h-2.5 overflow-hidden rounded-full" aria-hidden>
              {phaseSegments(est.length).map((seg) => (
                <div key={seg.id} style={{ flex: seg.to - seg.from + 1, background: PHASE_COLOUR[seg.id], opacity: seg.id === est.phase.id ? 1 : 0.45 }} />
              ))}
              <div className="absolute top-[-3px] h-4 w-1 rounded-full bg-[var(--text-primary)]" style={{ left: `calc(${((est.day - 0.5) / est.length) * 100}% - 2px)` }} />
            </div>
            <p id="rhythm-next" className="text-xs text-[var(--text-primary)]">
              {(() => { const n = daysUntil(today, est.nextStart); return n <= 0 ? 'Je regels kunnen nu elk moment komen.' : n === 1 ? 'Morgen waarschijnlijk je regels.' : `Nog ongeveer ${n} dagen tot je regels (rond ${formatDateNl(est.nextStart)}).`; })()}
            </p>
          </div>
          <p className="text-[var(--text-primary)]"><strong>Dag {est.day}</strong> · waarschijnlijk <strong>{est.phase.name}</strong> <span className="text-[var(--text-secondary)]">({est.phase.season})</span></p>
          <p className="text-[var(--text-primary)]">{est.phase.meaning}</p>
          <ul className="space-y-1 text-xs text-[var(--text-secondary)]">
            <li><span className="text-[var(--text-primary)]">Plannen:</span> {est.phase.plan}</li>
            <li><span className="text-[var(--text-primary)]">Bewegen:</span> {est.phase.move}</li>
            <li><span className="text-[var(--text-primary)]">Eten:</span> {est.phase.food}</li>
          </ul>
          {upcomingPhases(est).length > 0 && (
            <ul id="rhythm-upcoming" className="space-y-0.5 pt-1 text-xs text-[var(--text-secondary)]">
              {upcomingPhases(est).map((u) => (
                <li key={u.id} className="flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: PHASE_COLOUR[u.id] }} />{u.name} vanaf {formatDateNl(u.date)}</li>
              ))}
            </ul>
          )}
          <p className="text-[11px] text-[var(--text-secondary)]">{est.certaintyText} Voelt het anders? Dan wint wat jij voelt.</p>
        </div>
      ) : (
        <p className="rounded-2xl bg-[var(--surface-2)] p-4 text-xs text-[var(--text-secondary)]">Nog geen schatting. Duid hieronder de dag aan waarop het voelde als je regels{starts.length ? ' (je laatste aanduiding is te lang geleden)' : ''}.</p>
      )}

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-secondary)]">
          <span>Voor</span>
          {[0, -1, -2].map((n) => {
            const d = shift(today, n);
            return <button key={n} type="button" onClick={() => setDay(d)} className={chip(day === d)}>{n === 0 ? 'vandaag' : n === -1 ? 'gisteren' : 'eergisteren'}</button>;
          })}
          <input type="date" value={day} max={today} onChange={(e) => e.target.value && setDay(e.target.value)} className="rounded-full border border-[var(--border-subtle)] bg-transparent px-2 py-1 text-xs text-[var(--text-primary)]" aria-label="Andere dag" />
        </div>
        <button type="button" id="rhythm-period-feel" onClick={() => update((s) => setPeriodFeel(s, day, !entry?.periodFeel))}
          className={`w-full rounded-2xl border px-4 py-2.5 text-sm ${entry?.periodFeel ? 'border-[var(--accent-secondary)] bg-[var(--surface-2)] text-[var(--text-primary)]' : 'border-[var(--border-strong)] text-[var(--text-primary)]'}`}>
          {entry?.periodFeel ? `✓ ${formatDateNl(day)} voelt als mijn regels` : `Dit voelt als mijn regels (${formatDateNl(day)})`}
        </button>
        <p className="text-xs text-[var(--text-secondary)]">Wat voel je {day === today ? 'vandaag' : `op ${formatDateNl(day)}`}?</p>
        <div className="flex flex-wrap gap-1.5">
          {SIGN_GROUPS.map((g) => {
            const picked = g.signs.filter((x) => entry?.signs.includes(x.id));
            const open = openGroup === g.id;
            return (
              <button key={g.id} type="button" data-group={g.id} aria-expanded={open} onClick={() => setOpenGroup(open ? null : g.id)}
                className={`rhythm-group rounded-full border px-3 py-1.5 text-xs ${open ? 'border-[var(--accent-secondary)] bg-[var(--surface-2)] text-[var(--text-primary)]' : picked.length ? 'border-[var(--border-strong)] text-[var(--text-primary)]' : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'}`}>
                {g.title}{picked.length ? ` · ${g.single ? picked[0].label : picked.length}` : ''} {open ? '▴' : '▾'}
              </button>
            );
          })}
        </div>
        {SIGN_GROUPS.filter((g) => g.id === openGroup).map((g) => (
          <div key={g.id} className="space-y-1.5 rounded-2xl bg-[var(--surface-2)] p-3">
            {g.single && <p className="text-[11px] text-[var(--text-secondary)]">Kies er één.</p>}
            <div className="flex flex-wrap gap-1.5">
              {g.signs.map((x) => (
                <button key={x.id} type="button" className={`rhythm-sign ${chip(Boolean(entry?.signs.includes(x.id)))}`} onClick={() => update((st) => toggleSign(st, day, x.id))}>{x.label}</button>
              ))}
            </div>
            {g.id === 'blood' && <p className="text-[11px] text-[var(--text-secondary)]">Licht of echt bloed? Dan telt die dag vanzelf als "voelt als mijn regels".</p>}
          </div>
        ))}
        <p className="text-[11px] text-[var(--text-secondary)]">Maan nu: {moon.phaseNameNl.toLowerCase()}. Valt je gevoel vaak samen met volle maan, dan zie je dat hier na een paar keer vanzelf.</p>
      </div>

      <p className="text-[11px] text-[var(--text-secondary)]">Jarvis houdt hier zelf rekening mee in Privé (planning, workout, eten). Nooit in meldingen.</p>
    </section>
  );
};
