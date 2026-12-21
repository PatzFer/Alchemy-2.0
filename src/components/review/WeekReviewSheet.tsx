import React, { useEffect, useMemo, useState } from 'react';
import { X, Loader2, Sparkles, Check, Plus, RotateCcw } from 'lucide-react';
import type { DailyCheckIn, FoodLogEntry, Goal, Idea, MovementSession, ProgressLog, Task, WaterTrackerState } from '../../types';
import { collectMarilunaFacts, collectPersonalFacts, localReview, type WeekRange, type WeekReview } from '../../lib/weekReview';
import { requestWeekReview } from '../../lib/aiService';
import { formatSleepDuration } from '../../lib/healthUtils';
import { getIsoWeekKey, getWeekFocusIdeas } from '../../lib/weekFocus';

interface Props {
  range: WeekRange;
  today: string;
  existing?: WeekReview;
  previous?: WeekReview;
  data: {
    checkIns: DailyCheckIn[];
    water?: WaterTrackerState;
    foodLog?: FoodLogEntry[];
    movement: MovementSession[];
    progressLogs: ProgressLog[];
    tasks: Task[];
    goals: Goal[];
    ideas: Idea[];
  };
  onSave: (review: WeekReview) => void;
  onClose: () => void;
}

const MONTHS = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
const short = (d: string) => { const [, m, day] = d.split('-').map(Number); return `${day} ${MONTHS[m - 1]}`; };

/** Zondag: terugblik op je week en 3 keuzes voor de volgende. */
export const WeekReviewSheet: React.FC<Props> = ({ range, today, existing, previous, data, onSave, onClose }) => {
  const facts = useMemo(() => existing?.facts ?? collectPersonalFacts({ range, today, checkIns: data.checkIns, water: data.water, foodLog: data.foodLog, movement: data.movement, progressLogs: data.progressLogs, tasks: data.tasks, goals: data.goals, previous }), [existing, range.weekKey]);
  const mariluna = useMemo(() => existing?.mariluna ?? collectMarilunaFacts({ range, tasks: data.tasks, ideas: data.ideas, weekFocus: getWeekFocusIdeas(data.ideas, getIsoWeekKey(new Date(`${range.start}T12:00:00`))) }), [existing, range.weekKey]);
  const fallback = useMemo(() => localReview(facts), [facts]);
  const [text, setText] = useState(existing ?? null as Pick<WeekReview, 'story' | 'wentWell' | 'couldBetter' | 'suggestions'> | null);
  const [source, setSource] = useState<'jarvis' | 'local'>(existing?.source ?? 'local');
  const [loading, setLoading] = useState(!existing);
  const [note, setNote] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string[]>(existing?.chosen.map((c) => c.text) ?? []);
  const [own, setOwn] = useState('');

  const ask = async () => {
    setLoading(true);
    setNote(null);
    try {
      const r = await requestWeekReview(facts);
      setText(r);
      setSource('jarvis');
    } catch (e) {
      setText(fallback);
      setSource('local');
      const status = (e as { status?: number }).status;
      setNote(status === 403
        ? (e as Error).message
        : 'Jarvis is even niet bereikbaar. Dit is de versie zonder AI; je kunt het straks opnieuw proberen.');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { if (!existing) void ask(); }, []);

  const shown = text ?? fallback;
  const readOnly = Boolean(existing);
  const toggle = (s: string) => setChosen((c) => (c.includes(s) ? c.filter((x) => x !== s) : c.length >= 3 ? c : [...c, s]));
  const addOwn = () => {
    const t = own.trim().slice(0, 80);
    if (!t || chosen.length >= 3) return;
    setChosen((c) => [...c, t]);
    setOwn('');
  };
  const save = () => {
    onSave({
      weekKey: range.weekKey, start: range.start, end: range.end,
      createdAt: new Date().toISOString(), source, facts, mariluna,
      story: shown.story, wentWell: shown.wentWell, couldBetter: shown.couldBetter, suggestions: shown.suggestions,
      chosen: chosen.map((t) => ({ text: t, done: false })),
    });
    onClose();
  };

  const tile = (label: string, value: string, sub?: string) => (
    <div className="rounded-2xl bg-[var(--surface-2)] p-3">
      <p className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">{label}</p>
      <p className="text-lg font-semibold tabular-nums text-[var(--text-primary)]">{value}</p>
      {sub && <p className="text-[10px] text-[var(--text-muted)]">{sub}</p>}
    </div>
  );

  const suggestions = [...new Set([...shown.suggestions, ...chosen])];

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="week-review-title" className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs" onClick={onClose}>
      <div className="mx-auto my-6 w-[calc(100%-2rem)] max-w-lg space-y-5 rounded-3xl border border-[var(--border-strong)] bg-[var(--surface-1)] p-6 text-[var(--text-primary)] shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-secondary)]">Terugblik · {short(range.start)} tot {short(range.end)}</p>
            <h2 id="week-review-title" className="font-serif text-2xl">Je week in een notendop</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Sluiten" className="shrink-0 rounded-full p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-2)]"><X className="h-5 w-5" /></button>
        </div>

        {loading ? (
          <p className="inline-flex items-center gap-2 py-6 text-sm text-[var(--text-secondary)]"><Loader2 className="h-4 w-4 animate-spin" /> Jarvis bekijkt je week…</p>
        ) : (
          <>
            <p id="week-review-story" className="font-serif text-lg leading-snug">{shown.story}</p>
            {note && (
              <div className="flex items-start justify-between gap-3 rounded-xl bg-[var(--surface-2)] px-3 py-2">
                <p className="text-xs text-[var(--text-secondary)]">{note}</p>
                <button type="button" onClick={ask} className="inline-flex shrink-0 items-center gap-1 text-xs text-[var(--accent-secondary)]"><RotateCcw className="h-3.5 w-3.5" /> Opnieuw</button>
              </div>
            )}

            <div className="grid grid-cols-3 gap-2">
              {tile('Slaap', facts.avgSleepMins ? formatSleepDuration(facts.avgSleepMins) : '–', facts.checkIns ? `${facts.checkIns} check-ins` : 'geen check-ins')}
              {tile('Bewegen', `${facts.movementSessions}×`, facts.movementMinutes ? `${facts.movementMinutes} min` : undefined)}
              {tile('Water', `${facts.waterOnTargetDays}/${facts.days}`, 'dagen gehaald')}
              {tile('Energie', facts.avgEnergy ? `${String(facts.avgEnergy).replace('.', ',')}/5` : '–', facts.topMood ? `vaakst ${facts.topMood.toLowerCase()}` : undefined)}
              {tile('Eten', `${facts.foodDays}/${facts.days}`, facts.avgProtein ? `±${facts.avgProtein} g eiwit` : 'dagen genoteerd')}
              {tile('Gewicht', facts.weightChangeKg !== undefined ? `${facts.weightChangeKg > 0 ? '+' : ''}${String(facts.weightChangeKg).replace('.', ',')} kg` : '–', facts.weighIns ? `${facts.weighIns}× gewogen` : 'niet gewogen')}
            </div>

            {shown.wentWell.length > 0 && (
              <div className="space-y-1">
                <p className="text-sm font-semibold text-emerald-300">Wat goed ging</p>
                {shown.wentWell.map((t) => <p key={t} className="text-sm text-[var(--text-secondary)]">✓ {t}</p>)}
              </div>
            )}
            {shown.couldBetter.length > 0 && (
              <div className="space-y-1">
                <p className="text-sm font-semibold text-amber-200">Wat beter kan</p>
                {shown.couldBetter.map((t) => <p key={t} className="text-sm text-[var(--text-secondary)]">→ {t}</p>)}
              </div>
            )}
            {facts.lastWeekChosen && (
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[var(--text-primary)]">Je keuzes van vorige week</p>
                {facts.lastWeekChosen.map((c) => <p key={c.text} className="text-sm text-[var(--text-secondary)]">{c.done ? '✓' : '○'} {c.text}</p>)}
              </div>
            )}

            <div className="space-y-2 rounded-2xl border border-purple-800/60 bg-purple-950/30 p-4">
              <p className="text-sm font-semibold text-purple-200">Mariluna deze week</p>
              <p className="text-sm text-[var(--text-secondary)]">
                {mariluna.tasksDone} {mariluna.tasksDone === 1 ? 'taak' : 'taken'} afgerond · {mariluna.ideasAdded} nieuwe {mariluna.ideasAdded === 1 ? 'idee' : 'ideeën'} · {mariluna.tasksOpen} nog open
              </p>
              {mariluna.weekFocus.length > 0 && <p className="text-xs text-[var(--text-muted)]">Weekkeuze: {mariluna.weekFocus.join(', ')}</p>}
              <p className="text-[10px] text-[var(--text-muted)]">Alleen tellingen. Mariluna en Privé blijven apart; Jarvis kreeg hierboven alleen je Privé-cijfers.</p>
            </div>

            <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
              <p className="text-sm font-semibold">{readOnly ? 'Je koos voor de week erna' : 'Kies er 3 voor volgende week'}</p>
              {readOnly ? (
                existing!.chosen.length ? existing!.chosen.map((c) => <p key={c.text} className="text-sm text-[var(--text-secondary)]">{c.done ? '✓' : '○'} {c.text}</p>) : <p className="text-sm text-[var(--text-muted)]">Niets gekozen.</p>
              ) : (
                <>
                  <div className="flex flex-wrap gap-2">
                    {suggestions.map((s) => {
                      const on = chosen.includes(s);
                      return (
                        <button key={s} type="button" aria-pressed={on} onClick={() => toggle(s)} disabled={!on && chosen.length >= 3}
                          className={`rounded-full border px-3 py-1.5 text-xs transition disabled:opacity-40 ${on ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white' : 'border-[var(--border-subtle)] bg-[var(--surface-2)] text-[var(--text-primary)]'}`}>
                          {on && <Check className="mr-1 inline h-3 w-3" />}{s}
                        </button>
                      );
                    })}
                  </div>
                  <form onSubmit={(e) => { e.preventDefault(); addOwn(); }} className="flex gap-2">
                    <input value={own} onChange={(e) => setOwn(e.target.value)} placeholder="Of zelf iets…" disabled={chosen.length >= 3}
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] disabled:opacity-40" />
                    <button type="submit" aria-label="Eigen keuze toevoegen" disabled={chosen.length >= 3 || !own.trim()} className="shrink-0 rounded-xl bg-[var(--surface-2)] px-3 disabled:opacity-40"><Plus className="h-4 w-4" /></button>
                  </form>
                  <p className="text-[11px] text-[var(--text-muted)]">{chosen.length}/3 gekozen. Minder mag ook.</p>
                  <div className="flex justify-end gap-2 pt-1">
                    <button type="button" onClick={onClose} className="rounded-full px-4 py-2 text-xs text-[var(--text-secondary)]">Later</button>
                    <button type="button" id="week-review-save" onClick={save} className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-primary)] px-5 py-2.5 text-xs font-medium text-white">
                      <Sparkles className="h-3.5 w-3.5" /> {chosen.length ? `Bewaar mijn ${chosen.length}` : 'Bewaar zonder keuze'}
                    </button>
                  </div>
                </>
              )}
            </div>
            <p className="text-[10px] text-[var(--text-muted)]">{source === 'jarvis' ? 'Geschreven door Jarvis op basis van je cijfers (geen notities).' : 'Gemaakt met vaste regels, zonder AI.'}</p>
          </>
        )}
      </div>
    </div>
  );
};
