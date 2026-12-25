import React, { useEffect, useState } from 'react';
import { Moon } from 'lucide-react';
import type { WellbeingState } from '../../types';
import { BODY_SIGNS, estimateRhythm, periodStarts, setPeriodFeel, toggleSign } from '../../lib/bodyRhythm';
import { getAstronomicalMoonPhase } from '../../lib/celestialUtils';
import { formatDateNl } from '../../lib/styleGuide';
import { HealthAiConsent } from './HealthAiConsent';

interface Props {
  wellbeing: WellbeingState;
  today: string;
  onUpdateWellbeing: (updater: (prev: WellbeingState) => WellbeingState) => void;
}

const chip = (on: boolean) => `rounded-full border px-3 py-1.5 text-xs ${on ? 'border-[var(--accent-secondary)] bg-[var(--surface-2)] text-[var(--text-primary)]' : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'}`;
const shift = (d: string, n: number) => { const [y, m, dd] = d.split('-').map(Number); return new Date(Date.UTC(y, m - 1, dd + n)).toISOString().slice(0, 10); };

/** Geschat lijfritme met een hormoonspiraal: jij duidt aan wanneer het als je regels voelt. */
export const BodyRhythmCard: React.FC<Props> = ({ wellbeing, today, onUpdateWellbeing }) => {
  const [day, setDay] = useState(today);
  const [jarvisAllowed, setJarvisAllowed] = useState<boolean | null>(null);
  const [askConsent, setAskConsent] = useState(false);
  const state = wellbeing.bodyRhythm;
  const est = estimateRhythm(state, today);
  const entry = (state?.days || []).find((d) => d.date === day);
  const moon = getAstronomicalMoonPhase(new Date());
  const starts = periodStarts(state);

  useEffect(() => {
    fetch('/api/security/permissions', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then((p) => setJarvisAllowed(Boolean(p?.allowCycleDataToAI && p?.allowPersonalDataToAI)))
      .catch(() => setJarvisAllowed(null));
  }, []);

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
          <p className="text-[var(--text-primary)]"><strong>Dag {est.day}</strong> · waarschijnlijk <strong>{est.phase.name}</strong> <span className="text-[var(--text-secondary)]">({est.phase.season})</span></p>
          <p className="text-[var(--text-primary)]">{est.phase.meaning}</p>
          <ul className="space-y-1 text-xs text-[var(--text-secondary)]">
            <li><span className="text-[var(--text-primary)]">Plannen:</span> {est.phase.plan}</li>
            <li><span className="text-[var(--text-primary)]">Bewegen:</span> {est.phase.move}</li>
            <li><span className="text-[var(--text-primary)]">Eten:</span> {est.phase.food}</li>
          </ul>
          <p className="text-[11px] text-[var(--text-secondary)]">{est.certaintyText} Volgende keer rond {formatDateNl(est.nextStart)}. Voelt het anders? Dan wint wat jij voelt.</p>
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
          {BODY_SIGNS.map((s) => (
            <button key={s.id} type="button" className={`rhythm-sign ${chip(Boolean(entry?.signs.includes(s.id)))}`} onClick={() => update((st) => toggleSign(st, day, s.id))}>{s.label}</button>
          ))}
        </div>
        <p className="text-[11px] text-[var(--text-secondary)]">Maan nu: {moon.phaseNameNl.toLowerCase()}. Valt je gevoel vaak samen met volle maan, dan zie je dat hier na een paar keer vanzelf.</p>
      </div>

      {jarvisAllowed === false && !askConsent && (
        <button type="button" id="rhythm-allow-jarvis" onClick={() => setAskConsent(true)} className="text-xs text-[var(--accent-secondary)] underline">
          Laat Jarvis hier rekening mee houden (planning, workout, eten)
        </button>
      )}
      {askConsent && (
        <HealthAiConsent
          permissions={{ allowPersonalDataToAI: true, allowCycleDataToAI: true }}
          title="Mag Jarvis je geschatte fase gebruiken?"
          detail="Dan krijgt Jarvis enkel de fase, de dag en je signalen van de laatste dagen, alleen in Privé. Nooit in meldingen. Uitzetten kan bij Instellingen. Voor de zekerheid vraag ik even je wachtwoord."
          onAllowed={() => { setAskConsent(false); setJarvisAllowed(true); }}
        />
      )}
      {jarvisAllowed && <p className="text-[11px] text-[var(--text-secondary)]">Jarvis houdt hier rekening mee in Privé.</p>}
    </section>
  );
};
