import React, { useState } from 'react';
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
            <p className="text-[11px] text-[#8A8175]">150 minuten per week is het advies voor een gezond hart. 2× kracht helpt je spieren houden terwijl je afvalt.</p>
          </div>
        )}

        <div className="flex items-end justify-between gap-1.5 h-28">
          {summary.days.map((day) => (
            <div key={day.date} className="flex-1 h-full flex flex-col items-center gap-1">
              <div className="w-full flex-1 flex items-end">
                <div
                  className={`week-bar relative w-full overflow-hidden rounded-md flex flex-col ${day.minutes > 0 ? (day.strength ? 'bg-[#7C8C5A]' : 'bg-[#B59A6A]') : 'bg-[#EAE3D5]'}`}
                  style={{ height: `${day.minutes > 0 ? Math.max(12, (day.minutes / maxDay) * 100) : 6}%` }}
                  title={day.steps ? `${day.minutes} min, waarvan ${day.stepsMinutes} min uit ${day.steps.toLocaleString('nl-BE')} stappen` : `${day.minutes} min`}
                >
                  {day.minutes > 0 && <span className="absolute inset-x-0 top-0.5 z-10 text-center text-[9px] font-medium leading-none text-white/90">{day.minutes}</span>}
                  {day.stepsMinutes > 0 && <div className="mt-auto w-full bg-[#7FA8C8]" style={{ height: `${(day.stepsMinutes / day.minutes) * 100}%` }} />}
                </div>
              </div>
              <span className={`text-[10px] ${day.isToday ? 'font-semibold text-[#2C2825]' : 'text-[#8A8175]'}`}>{day.letter}</span>
              {(() => {
                const steps = Math.max(day.steps, stepsLog?.[day.date] || 0, day.isToday ? todaySteps || 0 : 0);
                return steps > 0
                  ? <span className="day-steps text-[9px] leading-none text-[#4E6E86]">👣 {steps >= 1000 ? `${(steps / 1000).toLocaleString('nl-BE', { maximumFractionDigits: 1 })}k` : steps}</span>
                  : <span className="text-[9px] leading-none">&nbsp;</span>;
              })()}
            </div>
          ))}
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-xs">
            <span className="text-[#2C2825] font-medium">{summary.minutes} / {goal.weeklyMinutes} min</span>
            <span className="text-[#7A7167]">kracht {summary.strengthCount} / {goal.weeklyStrength}×</span>
          </div>
          <div className="h-2 rounded-full bg-[#EAE3D5] overflow-hidden">
            <div className="h-full rounded-full bg-[#7C8C5A]" style={{ width: `${pct}%` }} />
          </div>
          {summary.steps > 0 && (
            <p id="week-steps-line" className="text-xs text-[#4E6E86]">👣 {summary.steps.toLocaleString('nl-BE')} stappen deze week, telt mee als {summary.stepsMinutes} min wandelen.</p>
          )}
          <p className="text-[10px] text-[#8A8175]">Getal in het balkje = minuten. 👣 = je stappen die dag. Groen = kracht of pilates, blauw = je stappen, goud = de rest.</p>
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
        <div className="flex flex-wrap gap-2">
          {!suggestion.alreadyMoved ? (
            <button
              type="button"
              onClick={() => log(makeMovementEntry({ date: today, kind: suggestion.kind, minutes: suggestion.minutes, title: suggestion.kind.label }))}
              className="px-3 py-2 rounded-xl bg-[#2C2825] text-white text-xs"
            >
              Gedaan ✓
            </button>
          ) : null}
          {suggestion.alternatives.map((alt) => (
            <button
              key={alt.title}
              type="button"
              onClick={() => log(makeMovementEntry({ date: today, kind: alt.kind, minutes: alt.minutes, title: alt.kind.label }))}
              className="px-3 py-2 rounded-xl border border-[#DDD4C5] text-[#2C2825] text-xs"
            >
              {alt.kind.emoji} {alt.title} gedaan
            </button>
          ))}
        </div>
        {onOpenAssistantWithPrompt && (
          <button
            type="button"
            onClick={() =>
              onOpenAssistantWithPrompt(
                `Ik heb ${effectiveEnergy === 'very_low' || effectiveEnergy === 'low' ? 'weinig' : 'redelijk wat'} energie vandaag en deze week ${summary.minutes} minuten bewogen (${summary.strengthCount}× kracht). Geef me één concreet beweegidee voor vandaag, thuis of buiten, met wat ik precies doe.`
              )
            }
            className="text-[11px] text-[#8C7654] underline"
          >
            Liever iets anders? Vraag het Jarvis
          </button>
        )}
      </section>

      {/* Quick log */}
      <section className="rounded-2xl border border-[#E5DDD0] bg-[#FCFAF6] p-4 space-y-3">
        <h4 className="text-sm font-medium text-[#2C2825]">Iets gedaan? Noteer het snel</h4>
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
          {[10, 15, 20, 30, 45, 60, 90].map((m) => (
            <button key={m} type="button" onClick={() => setLogMinutes(m)} className={`px-2.5 py-1 rounded-full border ${logMinutes === m ? 'bg-[#2C2825] text-white border-[#2C2825]' : 'bg-white border-[#DDD4C5]'}`}>
              {m}
            </button>
          ))}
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
