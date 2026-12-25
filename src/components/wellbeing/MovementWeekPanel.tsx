import { StepsSyncBar } from './StepsSyncBar';
import { MinutePicker } from './MinutePicker';
import { WorkoutVideosPanel } from './WorkoutVideosPanel';
import { DAILY_STEPS_GOAL } from '../../lib/stepsGoal';
import React, { useState } from 'react';
import { ChevronDown, Footprints } from 'lucide-react';
import { useCollapsed } from '../../lib/useCollapsed';
import { CycleProfile, DailyCheckIn, EnergyLevel, MovementSession, WellbeingState } from '../../types';
import {
  DEFAULT_MOVEMENT_GOAL,
  makeMovementEntry,
  MOVE_KINDS,
  MoveKind,
  MovementGoal,
  suggestMovementToday,
  summarizeWeek,
  weekLine,
} from '../../lib/movementPlanner';

interface MovementWeekPanelProps {
  wellbeing: WellbeingState;
  onUpdateWellbeing: (updater: (prev: WellbeingState) => WellbeingState) => void;
  todayCheckIn?: DailyCheckIn;
  cycleProfile?: CycleProfile;
  onOpenAssistantWithPrompt?: (prompt: string) => void;
  /** Stappen van vandaag van je gsm (ook onder 1000). */
  todaySteps?: number;
  /** Stappen per dag van je gsm (ook kleine aantallen). */
  stepsLog?: Record<string, number>;
}

const localToday = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const ENERGY_CHOICES: { id: EnergyLevel; label: string }[] = [
  { id: 'very_low', label: 'Op' },
  { id: 'low', label: 'Moe' },
  { id: 'normal', label: 'Oké' },
  { id: 'good', label: 'Goed' },
];

const FEELINGS: { id: NonNullable<MovementSession['perceivedExertion']>; label: string }[] = [
  { id: 'effortless', label: 'Licht' },
  { id: 'pleasantly_challenged', label: 'Lekker' },
  { id: 'heavy', label: 'Zwaar' },
];

export const MovementWeekPanel: React.FC<MovementWeekPanelProps> = ({
  wellbeing,
  onUpdateWellbeing,
  todayCheckIn,
  cycleProfile,
  onOpenAssistantWithPrompt,
  todaySteps,
  stepsLog,
}) => {
  const today = localToday();
  const prefs = wellbeing.preferences?.movementPreferences;
  const goal: MovementGoal = {
    weeklyMinutes: prefs?.weeklyMinutesGoal ?? DEFAULT_MOVEMENT_GOAL.weeklyMinutes,
    weeklyStrength: prefs?.weeklyStrengthGoal ?? DEFAULT_MOVEMENT_GOAL.weeklyStrength,
  };
  const [energy, setEnergy] = useState<EnergyLevel | undefined>(undefined);
  const [logKind, setLogKind] = useState<MoveKind>(MOVE_KINDS[0]);
  const [logMinutes, setLogMinutes] = useState(30);
  const [logFeeling, setLogFeeling] = useState<MovementSession['perceivedExertion']>();
  const [logTitle, setLogTitle] = useState('');
  const [justLogged, setJustLogged] = useState<string | null>(null);
  const [editingGoal, setEditingGoal] = useState(false);

  const history = wellbeing.movementHistory || [];
  const summary = summarizeWeek(history, today);
  const effectiveEnergy = energy ?? todayCheckIn?.energy ?? 'normal';
  const recentBody = (cycleProfile?.symptomLogs || []).some(
    (log) =>
      log.date <= today &&
      Date.parse(today) - Date.parse(log.date) <= 2 * 86400000 &&
      ((log.bleeding && log.bleeding !== 'none') || log.symptoms.includes('cramps') || log.symptoms.includes('fatigue'))
  );
  const suggestion = suggestMovementToday({ history, today, energy: effectiveEnergy, goal, takeItEasy: recentBody });

  const [logOpen, toggleLog] = useCollapsed('quick_log');
  const log = (entry: MovementSession) => {
    onUpdateWellbeing((prev) => ({ ...prev, movementHistory: [entry, ...(prev.movementHistory || [])] }));
    setJustLogged(`${entry.title} · ${entry.actualDurationMins} min`);
    setTimeout(() => setJustLogged(null), 4000);
  };

  const saveGoal = (next: Partial<MovementGoal>) => {
    onUpdateWellbeing((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        movementPreferences: {
          ...prev.preferences.movementPreferences,
          weeklyMinutesGoal: next.weeklyMinutes ?? goal.weeklyMinutes,
          weeklyStrengthGoal: next.weeklyStrength ?? goal.weeklyStrength,
        },
      },
    }));
  };

  // Eén kleurfamilie, van licht naar donker: zand (stappen), oudroze (ander bewegen), diep roze (workout).
  const BAR = { strength: '#A9677C', steps: '#E3CDB8', other: '#CF9A94', empty: 'rgba(227,205,184,0.10)' };
  const pct = Math.min(100, Math.round((summary.minutes / Math.max(1, goal.weeklyMinutes)) * 100));
  const maxDay = Math.max(30, ...summary.days.map((d) => d.minutes));

  return (
    <div className="space-y-5">
      {/* Week */}
      <section className="rounded-2xl border border-[#E5DDD0] bg-[#FCFAF6] p-4 sm:p-5 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="font-serif text-lg text-[#2C2825]">Deze week</h3>
            <p className="text-xs text-[#70665A]">{weekLine(summary, goal, today)}</p>
          </div>
          <button type="button" onClick={() => setEditingGoal((v) => !v)} className="text-[11px] text-[#8C7654] underline whitespace-nowrap">
            {editingGoal ? 'Klaar' : 'Weekdoel'}
          </button>
        </div>

        {editingGoal && (
          <div className="space-y-2 text-xs text-[#5C5346]">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="w-24">Minuten</span>
              {[60, 90, 120, 150, 200].map((m) => (
                <button key={m} type="button" onClick={() => saveGoal({ weeklyMinutes: m })} className={`px-2.5 py-1 rounded-full border ${goal.weeklyMinutes === m ? 'bg-[#2C2825] text-white border-[#2C2825]' : 'bg-white border-[#DDD4C5]'}`}>
                  {m}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="w-24">Kracht / week</span>
              {[0, 1, 2, 3].map((n) => (
                <button key={n} type="button" onClick={() => saveGoal({ weeklyStrength: n })} className={`px-2.5 py-1 rounded-full border ${goal.weeklyStrength === n ? 'bg-[#2C2825] text-white border-[#2C2825]' : 'bg-white border-[#DDD4C5]'}`}>
                  {n}×
                </button>
              ))}
            </div>
            <p className="text-[11px] text-[#8A8175]">150 minuten per week is het advies voor een gezond hart. 2× een workout helpt je spieren houden terwijl je afvalt.</p>
          </div>
        )}

        <div className="flex items-end justify-between gap-1.5 h-28">
          {summary.days.map((day) => (
            <div key={day.date} className="flex-1 h-full flex flex-col items-center gap-1">
              <div className="w-full flex-1 flex items-end">
                <div
                  className="week-bar relative w-full overflow-hidden rounded-lg flex flex-col gap-[2px]"
                  style={{ height: `${day.minutes > 0 ? Math.max(12, (day.minutes / maxDay) * 100) : 6}%`, background: day.minutes > 0 ? (day.stepsMinutes >= day.minutes ? BAR.steps : day.strength ? BAR.strength : BAR.other) : BAR.empty }}
                  title={day.steps ? `${day.minutes} min, waarvan ${day.stepsMinutes} min uit ${day.steps.toLocaleString('nl-BE')} stappen` : `${day.minutes} min`}
                >
                  {day.stepsMinutes > 0 && day.stepsMinutes < day.minutes && <div className="mt-auto w-full" style={{ background: BAR.steps, height: `${(day.stepsMinutes / day.minutes) * 100}%` }} />}
                </div>
              </div>
              <span className={`text-[10px] ${day.isToday ? 'font-semibold text-[#2C2825]' : 'text-[#8A8175]'}`}>{day.letter}</span>
              {(() => {
                const steps = Math.max(day.steps, stepsLog?.[day.date] || 0, day.isToday ? todaySteps || 0 : 0);
                return steps > 0
                  ? <span className="day-steps text-[9px] leading-none text-[#E3CDB8]"><Footprints className="mr-0.5 inline h-2.5 w-2.5" />{steps >= 1000 ? `${(steps / 1000).toLocaleString('nl-BE', { maximumFractionDigits: 1 })}k` : steps}</span>
                  : <span className="text-[9px] leading-none">&nbsp;</span>;
              })()}
            </div>
          ))}
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-xs">
            <span className="text-[#2C2825] font-medium">{summary.minutes} / {goal.weeklyMinutes} min</span>
            <span className="text-[#7A7167]">workout {summary.strengthCount}{goal.weeklyStrength > 0 ? ` / ${goal.weeklyStrength}` : ''}×</span>
          </div>
          <div className="h-2 rounded-full bg-[#EAE3D5] overflow-hidden">
            <div className="h-full rounded-full" style={{ width: `${pct}%`, background: `linear-gradient(90deg, ${BAR.steps}, ${BAR.other}, ${BAR.strength})` }} />
          </div>
          {summary.steps > 0 && (
            <p id="week-steps-line" className="text-xs text-[#E3CDB8]"><Footprints className="mr-1 inline h-3.5 w-3.5" />{summary.steps.toLocaleString('nl-BE')} stappen deze week, telt mee als {summary.stepsMinutes} min wandelen.</p>
          )}
          <p id="week-legend" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-[#8A8175]">
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: BAR.steps }} /> je stappen</span>
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: BAR.strength }} /> workout (kracht, pilates)</span>
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: BAR.other }} /> ander bewegen (wandeling, fietsen, yoga, dansen…)</span>
          </p>
          {(todaySteps ?? 0) > 0 && (
            <p id="week-today-steps" className="text-xs text-[#8A8175]">Vandaag: <span className="text-[#E3CDB8] font-medium">{(todaySteps ?? 0).toLocaleString('nl-BE')}</span> / {DAILY_STEPS_GOAL.toLocaleString('nl-BE')} stappen{(todaySteps ?? 0) < 1000 ? ' · vanaf 1000 telt het mee als beweging' : ''}</p>
          )}
          <StepsSyncBar />
        </div>
      </section>

      {/* Today */}
      <section className="rounded-2xl border border-[#E5DDD0] bg-white p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#5C5346]">
          <span>Hoe voel je je?</span>
          {ENERGY_CHOICES.map((choice) => (
            <button
              key={choice.id}
              type="button"
              onClick={() => setEnergy(choice.id)}
              className={`px-2.5 py-1 rounded-full border ${effectiveEnergy === choice.id ? 'bg-[#2C2825] text-white border-[#2C2825]' : 'bg-white border-[#DDD4C5]'}`}
            >
              {choice.label}
            </button>
          ))}
        </div>
        <div>
          <div className="text-[10px] uppercase tracking-wider text-[#8C7654]">Voorstel voor vandaag</div>
          <h4 className="font-serif text-lg text-[#2C2825]">{suggestion.kind.emoji} {suggestion.title}</h4>
          <p className="text-xs text-[#70665A]">{suggestion.why}</p>
        </div>
        {/* Eén knop voor het voorstel; al de rest noteer je hieronder. */}
        {!suggestion.alreadyMoved && suggestion.title !== 'Vrije keuze' && (
          <button
            type="button"
            id="suggestion-done"
            onClick={() => log(makeMovementEntry({ date: today, kind: suggestion.kind, minutes: suggestion.minutes, title: suggestion.kind.label }))}
            className="px-3 py-2 rounded-xl bg-[#2C2825] text-white text-xs"
          >
            Gedaan ✓
          </button>
        )}
        {suggestion.alternatives.length > 0 && (
          <p className="text-[11px] text-[#8A8175]">Ook goed: {suggestion.alternatives.map((alt) => `${alt.kind.emoji} ${alt.title}`).join(' · ')}</p>
        )}
        {onOpenAssistantWithPrompt && (
          <button
            type="button"
            onClick={() =>
              onOpenAssistantWithPrompt(
                `Ik heb ${effectiveEnergy === 'very_low' || effectiveEnergy === 'low' ? 'weinig' : 'redelijk wat'} energie vandaag en deze week ${summary.minutes} minuten bewogen (${summary.strengthCount}× workout). Geef me één concreet beweegidee voor vandaag, thuis of buiten, met wat ik precies doe.`
              )
            }
            className="text-[11px] text-[#8C7654] underline"
          >
            Liever iets anders? Vraag het Jarvis
          </button>
        )}
      </section>

      <WorkoutVideosPanel
        videos={wellbeing.savedWorkoutVideos || []}
        today={today}
        onChange={(next) => onUpdateWellbeing((prev) => ({ ...prev, savedWorkoutVideos: next }))}
        onLog={log}
      />

      {/* Quick log */}
      <section id="quick-log" className={`rounded-2xl border border-[#E5DDD0] bg-[#FCFAF6] p-4 space-y-3 ${logOpen ? '' : 'is-collapsed'}`}>
        <button type="button" id="quick-log-toggle" onClick={toggleLog} aria-expanded={logOpen} className="flex items-center gap-1.5 text-sm font-medium text-[#2C2825]">
          <ChevronDown className={`h-4 w-4 transition-transform ${logOpen ? '' : '-rotate-90'}`} /> Iets gedaan? Noteer het hier
        </button>
        <div className="flex flex-wrap gap-1.5">
          {MOVE_KINDS.map((k) => (
            <button
              key={k.id}
              type="button"
              onClick={() => setLogKind(k)}
              className={`px-3 py-1.5 rounded-full border text-xs ${logKind.id === k.id ? 'bg-[#2C2825] text-white border-[#2C2825]' : 'bg-white text-[#2C2825] border-[#DDD4C5]'}`}
            >
              {k.emoji} {k.label}
            </button>
          ))}
        </div>
        {logKind.id === 'other' && (
          <input
            value={logTitle}
            onChange={(e) => setLogTitle(e.target.value)}
            placeholder="Wat deed je? Bv. tuinieren"
            className="w-full px-3 py-2 rounded-xl bg-white border border-[#DDD4C5] text-xs text-[#2C2825]"
          />
        )}
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#5C5346]">
          <span className="w-16">Minuten</span>
          <MinutePicker id="log-minutes-custom" value={logMinutes} onChange={setLogMinutes} chipClass={(on) => `px-2.5 py-1 rounded-full border ${on ? 'bg-[#2C2825] text-white border-[#2C2825]' : 'bg-white border-[#DDD4C5]'}`} />
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#5C5346]">
          <span className="w-16">Voelde</span>
          {FEELINGS.map((f) => (
            <button key={f.id} type="button" onClick={() => setLogFeeling(logFeeling === f.id ? undefined : f.id)} className={`px-2.5 py-1 rounded-full border ${logFeeling === f.id ? 'bg-[#2C2825] text-white border-[#2C2825]' : 'bg-white border-[#DDD4C5]'}`}>
              {f.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            log(makeMovementEntry({ date: today, kind: logKind, minutes: logMinutes, title: logKind.id === 'other' ? logTitle : undefined, feeling: logFeeling }));
            setLogTitle('');
            setLogFeeling(undefined);
          }}
          className="w-full px-3 py-2.5 rounded-xl bg-[#2C2825] text-white text-xs"
        >
          Noteer {logKind.label.toLocaleLowerCase('nl')} · {logMinutes} min
        </button>
        {justLogged && <p className="text-xs text-[#4E5B37]">✓ Genoteerd: {justLogged}. Goed gedaan.</p>}
      </section>
    </div>
  );
};
