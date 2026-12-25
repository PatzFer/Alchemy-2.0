import { BodyRhythmCard } from '../wellbeing/BodyRhythmCard';
import type { WellbeingState } from '../../types';
import React from 'react';
import { Sparkles } from 'lucide-react';
import type { DailyCheckIn, DailyIntention } from '../../types';
import { MoonRhythmStrip } from '../MoonRhythmStrip';
import { CheckInCard } from '../CheckInModal';
import { checkInOn, checkInSummary, localDateKey, moodLabel, rhythmOverview } from '../../lib/checkIn';
import { formatSleepDuration } from '../../lib/healthUtils';
import { formatDateNl } from '../../lib/styleGuide';
import type { WeekRange, WeekReview } from '../../lib/weekReview';
import { cardOf, ritualPatterns, type DailyRitual } from '../../lib/dailyRitual';
import { tarotOf } from '../../lib/tarot';

interface Props {
  dailyCheckIns: DailyCheckIn[];
  onOpenCheckIn?: (date?: string) => void;
  onOpenAssistantWithPrompt?: (prompt: string) => void;
  weekReviews?: WeekReview[];
  onOpenWeekReview?: (range?: WeekRange, existing?: WeekReview) => void;
  dailyRituals?: DailyRitual[];
  wellbeing?: WellbeingState;
  onUpdateWellbeing?: (updater: (prev: WellbeingState) => WellbeingState) => void;
  intentions?: DailyIntention[];
}

const ENERGY_COLOUR = ['', '#7C5A6B', '#9A6B6F', '#A3979F', '#BDA078', '#D9B86A'];
const weekday = (date: string) => {
  const [y, m, d] = date.split('-').map(Number);
  return new Intl.DateTimeFormat('nl-BE', { weekday: 'narrow' }).format(new Date(y, m - 1, d, 12));
};

/** Ritme: de maan, en hoe je je de laatste weken voelde. Geen cyclusfases. */
export const RhythmView: React.FC<Props> = ({ dailyCheckIns, onOpenCheckIn, onOpenAssistantWithPrompt, weekReviews = [], onOpenWeekReview, dailyRituals = [], intentions = [], wellbeing, onUpdateWellbeing }) => {
  // Ook dagen met enkel een tarotkaart (0 = De Dwaas telt ook mee).
  const ritualDays = dailyRituals
    .filter((d) => typeof d.tarot === 'number' || d.card || d.eveningLine || d.intentionKept)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 7);
  const patterns = ritualPatterns(dailyRituals, dailyCheckIns, localDateKey());
  const intentionOf = (date: string) => intentions.find((i) => i.date === date && i.realm === 'personal');
  const today = localDateKey();
  const r = rhythmOverview(dailyCheckIns, today, 14);
  const todayCheckIn = checkInOn(dailyCheckIns, today);
  const recent = [...dailyCheckIns].filter((c) => c.date <= today).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 7);

  return (
    <div className="space-y-5">
      {onOpenCheckIn && <CheckInCard id="rhythm-checkin" checkIn={todayCheckIn} onOpen={() => onOpenCheckIn()} />}

      <section id="rhythm-pattern" className="space-y-4 rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5">
        <div>
          <h3 className="font-serif text-lg text-[var(--text-primary)]">Je laatste twee weken</h3>
          <p className="text-xs text-[var(--text-secondary)]">
            {r.checkedIn === 0
              ? 'Nog geen check-ins. Na een paar dagen zie je hier je patroon.'
              : `${r.checkedIn} van de 14 dagen ingecheckt.`}
          </p>
        </div>

        <div className="flex h-28 items-end gap-1" role="img" aria-label="Slaap per nacht, de kleur toont je energie">
          {r.days.map((d) => {
            const hours = d.sleepMins ? d.sleepMins / 60 : 0;
            const height = d.sleepMins ? Math.max(8, Math.min(100, (hours / 10) * 100)) : d.energy ? 8 : 4;
            return (
              <button type="button" key={d.date} data-day={d.date} onClick={() => onOpenCheckIn?.(d.date === today ? undefined : d.date)} className="rhythm-day flex flex-1 flex-col items-center gap-1 cursor-pointer rounded-md hover:bg-[var(--surface-2)]/40" title={`${formatDateNl(d.date)}${d.sleepMins ? ` · ${formatSleepDuration(d.sleepMins)} slaap` : ''}${d.energy ? ` · energie ${d.energy}/5` : ''}`}>
                <div className="flex h-24 w-full items-end">
                  <div className="w-full rounded-t-md" style={{ height: `${height}%`, background: d.energy ? ENERGY_COLOUR[d.energy] : 'var(--surface-2)' }} />
                </div>
                <span className={`text-[9px] ${d.date === today ? 'font-semibold text-[var(--text-primary)]' : 'text-[var(--text-muted)]'}`}>{weekday(d.date)}</span>
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-[var(--text-muted)]">
          <span>Hoogte = slaap</span>
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: ENERGY_COLOUR[1] }} /> weinig energie</span>
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: ENERGY_COLOUR[5] }} /> veel energie</span>
        </div>
        <p className="mt-1 text-[11px] text-[var(--text-muted)]">Tik op een dag om je slaap (of energie) alsnog in te vullen. Een laag balkje: die dag gaf je wel je energie, maar geen slaap.</p>

        {r.checkedIn > 0 && (
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-2xl bg-[var(--surface-2)] p-3">
              <p className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Slaap</p>
              <p className="font-serif text-lg text-[var(--text-primary)]">{r.avgSleepMins ? formatSleepDuration(r.avgSleepMins) : '–'}</p>
            </div>
            <div className="rounded-2xl bg-[var(--surface-2)] p-3">
              <p className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Energie</p>
              <p className="font-serif text-lg text-[var(--text-primary)]">{r.avgEnergy ? `${r.avgEnergy.toFixed(1).replace('.', ',')}/5` : '–'}</p>
            </div>
            <div className="rounded-2xl bg-[var(--surface-2)] p-3">
              <p className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Vaakst</p>
              <p className="font-serif text-lg text-[var(--text-primary)]">{moodLabel(r.topMood) ?? '–'}</p>
            </div>
          </div>
        )}

        {r.insights.length > 0 && (
          <ul className="space-y-1.5">
            {r.insights.map((i) => <li key={i} className="text-sm text-[var(--text-secondary)]">• {i}</li>)}
          </ul>
        )}

        {onOpenAssistantWithPrompt && r.checkedIn >= 3 && (
          <button type="button"
            onClick={() => onOpenAssistantWithPrompt('Kijk eens naar mijn check-ins van de laatste twee weken (slaap, energie, stemming). Wat valt je op, en wat is één ding dat ik deze week kan doen?')}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] px-4 py-2 text-xs text-[var(--text-primary)] hover:bg-[var(--surface-2)]">
            <Sparkles className="h-3.5 w-3.5" /> Bespreek met Jarvis
          </button>
        )}
      </section>

      {wellbeing && onUpdateWellbeing && <BodyRhythmCard wellbeing={wellbeing} today={localDateKey()} onUpdateWellbeing={onUpdateWellbeing} />}

      <section id="rhythm-ritual" className="space-y-3 rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5">
        <div>
          <h3 className="font-serif text-lg text-[var(--text-primary)]">Je dagritueel</h3>
          <p className="text-xs text-[var(--text-secondary)]">Kaart, intentie en je avondzin van de laatste dagen.</p>
        </div>
        {patterns.length > 0 ? (
          <ul className="space-y-1.5">
            {patterns.map((pt) => <li key={pt.text} className="flex gap-2 text-sm text-[var(--text-primary)]"><Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-secondary)]" />{pt.text}</li>)}
          </ul>
        ) : (
          <p className="text-xs text-[var(--text-secondary)]">Na een week of twee zie je hier wat opvalt. Nu nog gewoon doen.</p>
        )}
        {ritualDays.filter((d) => tarotOf(d.tarot) || cardOf(d.card)).length >= 2 && (
          <button type="button" id="ritual-ask-jarvis" className="text-xs text-[var(--accent-secondary)] underline"
            onClick={() => onOpenAssistantWithPrompt(`Mijn kaarten van de laatste dagen: ${ritualDays.slice().reverse().map((d) => { const c = tarotOf(d.tarot) || cardOf(d.card); return c ? `${formatDateNl(d.date)}: ${c.name} (${c.keyword})${d.eveningLine ? `, avondzin "${d.eveningLine}"` : ''}` : null; }).filter(Boolean).join('; ')}. Wat valt je op als je ze samen leest? Kort, eerlijk en zoals een vriendin, met één ding om deze week mee te nemen.`)}>
            Wat zeggen mijn kaarten samen? Vraag het Jarvis
          </button>
        )}
        {ritualDays.length > 0 && (
          <div className="divide-y divide-[var(--border-subtle)]">
            {ritualDays.map((d) => {
              const c = tarotOf(d.tarot) || cardOf(d.card);
              const it = intentionOf(d.date);
              return (
                <div key={d.date} className="py-2 text-xs">
                  <p className="text-[var(--text-secondary)]">{formatDateNl(d.date)}{c ? <> · <span className="text-[var(--text-primary)]">{c.name}</span>{c.keyword ? ` · ${c.keyword}` : ''}</> : ''}</p>
                  {it && <p className="text-[var(--text-primary)]">Intentie: {it.title}{d.intentionKept ? ` · ${d.intentionKept === 'ja' ? 'gelukt' : d.intentionKept === 'half' ? 'half' : 'niet'}` : it.completed ? ' · gelukt' : ''}</p>}
                  {d.eveningLine && <p className="italic text-[var(--text-secondary)]">"{d.eveningLine}"</p>}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {onOpenWeekReview && (
        <section id="rhythm-reviews" className="space-y-3 rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-serif text-lg text-[var(--text-primary)]">Weekterugblikken</h3>
            <button type="button" onClick={() => onOpenWeekReview()} className="rounded-full border border-[var(--border-strong)] px-3 py-1.5 text-xs text-[var(--text-primary)] hover:bg-[var(--surface-2)]">Terugblik maken</button>
          </div>
          {weekReviews.length === 0
            ? <p className="text-xs text-[var(--text-secondary)]">Elke zondag kijk je samen met Jarvis terug op je week. Ze verschijnen hier.</p>
            : <ul className="divide-y divide-[var(--border-subtle)]">
                {[...weekReviews].sort((a, b) => b.weekKey.localeCompare(a.weekKey)).slice(0, 8).map((w) => (
                  <li key={w.weekKey}>
                    <button type="button" onClick={() => onOpenWeekReview({ weekKey: w.weekKey, start: w.start, end: w.end }, w)} className="w-full py-2 text-left">
                      <p className="text-xs text-[var(--text-muted)]">Week van {formatDateNl(w.start)}</p>
                      <p className="text-sm text-[var(--text-primary)] line-clamp-2">{w.story}</p>
                      {w.chosen.length > 0 && <p className="text-[11px] text-[var(--text-secondary)]">{w.chosen.filter((c) => c.done).length} van {w.chosen.length} keuzes gedaan</p>}
                    </button>
                  </li>
                ))}
              </ul>}
        </section>
      )}

      <MoonRhythmStrip title="De maan" />

      {recent.length > 0 && (
        <section className="space-y-2 rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5">
          <h3 className="text-sm font-semibold text-[var(--accent-secondary)]">Laatste check-ins</h3>
          <ul className="divide-y divide-[var(--border-subtle)]">
            {recent.map((c) => (
              <li key={c.id} className="py-2">
                <p className="text-xs text-[var(--text-muted)]">{formatDateNl(c.date)}</p>
                <p className="text-sm text-[var(--text-primary)]">{checkInSummary(c) ?? 'Ingecheckt'}</p>
                {c.notes && <p className="text-xs italic text-[var(--text-secondary)]">"{c.notes}"</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};
