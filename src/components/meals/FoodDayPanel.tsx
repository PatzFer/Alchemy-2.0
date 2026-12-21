import React, { useMemo, useState } from 'react';
import {
  CycleSymptomLog,
  DailyCheckIn,
  FoundationFoodProfile,
  MovementSession,
  NutritionGoal,
  NutritionState,
  ProgressLog,
  Recipe,
} from '../../types';
import { tasteRulesFromProfile } from '../../lib/foodTaste';
import { estimateRecipePerPortion } from '../../lib/nutritionEstimate';
import { requestFoodEstimate } from '../../lib/aiService';
import {
  activeMinutesInLastDays,
  computeDayTargets,
  dayStatusLine,
  latestWeightKg,
  personalFoodTip,
  Range,
  totalsForDay,
} from '../../lib/nutritionTargets';
import { appendFoodLog, makeLogEntry, quickFoodsForTaste } from '../../lib/quickFoods';

export interface MealsPersonalContext {
  age?: number;
  heightMeters?: number;
  fallbackWeightKg?: number;
  progressLogs?: ProgressLog[];
  movement?: MovementSession[];
  checkIns?: DailyCheckIn[];
  symptomLogs?: CycleSymptomLog[];
}

interface FoodDayPanelProps {
  nutrition: NutritionState;
  onUpdateNutrition: (nutrition: NutritionState) => void;
  foodProfile?: FoundationFoodProfile;
  personal?: MealsPersonalContext;
  tonightRecipe?: Recipe;
  tonightPortions?: number;
  onOpenAssistantWithPrompt?: (prompt: string) => void;
  isNl: boolean;
}

export function localDateKey(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const GOALS: { id: NutritionGoal; label: string }[] = [
  { id: 'lose_gently', label: 'Rustig afvallen' },
  { id: 'maintain', label: 'Op gewicht blijven' },
  { id: 'energy', label: 'Meer energie' },
];

const Bar: React.FC<{ label: string; value: number; range: Range; unit: string }> = ({ label, value, range, unit }) => {
  const pct = Math.min(100, Math.round((value / Math.max(1, range.high)) * 100));
  const inRange = value >= range.low && value <= range.high;
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between text-xs">
        <span className="font-medium text-[#2C2825]">{label}</span>
        <span className="text-[#7A7167]">
          <span className="font-semibold text-[#2C2825]">{Math.round(value)}</span> / {range.low}–{range.high} {unit}
        </span>
      </div>
      <div className="h-2 rounded-full bg-[#EAE3D5] overflow-hidden">
        <div className={`h-full rounded-full ${inRange ? 'bg-[#7C8C5A]' : 'bg-[#B59A6A]'}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
};

export const FoodDayPanel: React.FC<FoodDayPanelProps> = ({
  nutrition,
  onUpdateNutrition,
  foodProfile,
  personal: personalProp,
  tonightRecipe,
  tonightPortions = 1,
  onOpenAssistantWithPrompt,
  isNl,
}) => {
  const personal: MealsPersonalContext = personalProp ?? {};
  const today = localDateKey();
  const hour = new Date().getHours();
  const [manualLabel, setManualLabel] = useState('');
  const [manualKcal, setManualKcal] = useState('');
  const [manualProtein, setManualProtein] = useState('');
  const [estimating, setEstimating] = useState(false);
  const [manualNote, setManualNote] = useState('');
  const [showBasis, setShowBasis] = useState(false);

  const goal = nutrition.nutritionGoal ?? 'lose_gently';
  const weightKg = latestWeightKg(personal.progressLogs, personal.fallbackWeightKg);
  const targets = useMemo(
    () =>
      computeDayTargets({
        weightKg,
        heightCm: personal.heightMeters ? Math.round(personal.heightMeters * 100) : undefined,
        age: personal.age,
        activeMinutesLast7: activeMinutesInLastDays(personal.movement, today),
        goal,
      }),
    [weightKg, personal.heightMeters, personal.age, personal.movement, today, goal]
  );
  const log = nutrition.foodLog || [];
  const todayEntries = log.filter((entry) => entry.date === today);
  const totals = totalsForDay(log, today);
  const quickFoods = useMemo(() => quickFoodsForTaste(tasteRulesFromProfile(foodProfile)), [foodProfile]);
  const tip = personalFoodTip({
    today,
    checkIns: personal.checkIns,
    symptomLogs: personal.symptomLogs,
    movement: personal.movement,
    totals,
    targets,
    hour,
  });
  const tonightLogged = tonightRecipe ? todayEntries.some((entry) => entry.recipeId === tonightRecipe.id) : false;

  const add = (entry: ReturnType<typeof makeLogEntry>) => {
    onUpdateNutrition({ ...nutrition, foodLog: appendFoodLog(log, entry, today) });
  };

  const remove = (id: string) => onUpdateNutrition({ ...nutrition, foodLog: log.filter((entry) => entry.id !== id) });

  const addManual = async (event: React.FormEvent) => {
    event.preventDefault();
    const label = manualLabel.trim();
    if (!label || estimating) return;
    let kcal = Number(manualKcal.replace(',', '.'));
    let protein = Number(manualProtein.replace(',', '.')) || 0;
    let estimated = false;
    setManualNote('');
    if (!manualKcal.trim()) {
      // Geen kcal ingevuld: Jarvis schat het meteen, zonder omweg via de chat.
      setEstimating(true);
      try {
        const estimate = await requestFoodEstimate(label);
        kcal = estimate.kcal;
        if (!manualProtein.trim()) protein = estimate.protein;
        estimated = true;
      } catch (err) {
        setManualNote(err instanceof Error ? err.message : 'Vul de kcal even zelf in.');
        return;
      } finally {
        setEstimating(false);
      }
    }
    if (!Number.isFinite(kcal) || kcal <= 0) {
      setManualNote('Die kcal snap ik niet. Een getal, zoals 250.');
      return;
    }
    // Without more info: split the rest roughly half carbs, half fat (by energy).
    const rest = Math.max(0, kcal - protein * 4);
    add(makeLogEntry(today, label, { kcal, protein, carbs: rest / 2 / 4, fat: rest / 2 / 9 }, 'manual'));
    setManualLabel('');
    setManualKcal('');
    setManualProtein('');
    setManualNote(estimated ? `Genoteerd, geschat op ~${Math.round(kcal)} kcal en ${Math.round(protein)} g eiwit. Klopt het niet? Verwijder en typ het zelf.` : 'Genoteerd.');
  };


  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-[#E5DDD0] bg-[#FCFAF6] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="font-serif text-lg text-[#2C2825]">{isNl ? 'Vandaag gegeten' : 'Eaten today'}</h3>
            <p className="text-xs text-[#70665A]">{dayStatusLine(totals, targets, hour)}</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {GOALS.map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => onUpdateNutrition({ ...nutrition, nutritionGoal: option.id })}
                className={`px-2.5 py-1 rounded-full text-[11px] border ${goal === option.id ? 'bg-[#2C2825] text-white border-[#2C2825]' : 'bg-white text-[#5C5346] border-[#DDD4C5]'}`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <Bar label="Energie" value={totals.kcal} range={targets.kcal} unit="kcal" />
          <Bar label="Eiwit" value={totals.protein} range={targets.protein} unit="g" />
          <div className="grid grid-cols-2 gap-3">
            <Bar label="Koolhydraten" value={totals.carbs} range={targets.carbs} unit="g" />
            <Bar label="Vet" value={totals.fat} range={targets.fat} unit="g" />
          </div>
        </div>

        <button type="button" onClick={() => setShowBasis((v) => !v)} className="text-[11px] text-[#8C7654] underline">
          {showBasis ? 'Verberg' : 'Hoe kom je aan dit doel?'}
        </button>
        {showBasis && (
          <ul className="text-[11px] text-[#7A7167] space-y-0.5 list-disc pl-4">
            {targets.basis.map((line) => (
              <li key={line}>{line}</li>
            ))}
            {!targets.hasWeight && <li>Vul je gewicht in bij Welzijn → Voortgang (of via Renpho) voor een persoonlijk doel.</li>}
            <li>Alles zijn schattingen. Een marge, geen examen.</li>
          </ul>
        )}

        <p className="text-xs text-[#4E5B37] bg-[#EEF1E6] rounded-xl px-3 py-2">✦ {tip}</p>
      </section>

      {tonightRecipe && (
        <section className="rounded-2xl border border-[#E5DDD0] bg-white p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[10px] uppercase tracking-wider text-[#8C7654]">Vanavond op het menu</div>
            <div className="font-serif text-sm text-[#2C2825] truncate">{tonightRecipe.name}</div>
            <div className="text-[11px] text-[#7A7167]">~{estimateRecipePerPortion(tonightRecipe).kcal} kcal per portie</div>
          </div>
          <button
            type="button"
            disabled={tonightLogged}
            onClick={() =>
              add(makeLogEntry(today, tonightRecipe.name, estimateRecipePerPortion(tonightRecipe), 'recipe', { recipeId: tonightRecipe.id, portions: 1 }))
            }
            className="shrink-0 px-3 py-2 rounded-xl bg-[#2C2825] text-white text-xs disabled:opacity-50"
          >
            {tonightLogged ? '✓ Gegeten' : 'Gegeten'}
          </button>
        </section>
      )}

      <section className="rounded-2xl border border-[#E5DDD0] bg-[#FCFAF6] p-4 space-y-3">
        <h4 className="text-sm font-medium text-[#2C2825]">{isNl ? 'Snel toevoegen' : 'Quick add'}</h4>
        <div className="flex flex-wrap gap-1.5">
          {quickFoods.map((food) => (
            <button
              key={food.id}
              type="button"
              onClick={() => add(makeLogEntry(today, food.label, food, 'quick'))}
              className="px-3 py-1.5 rounded-full bg-white border border-[#DDD4C5] text-xs text-[#2C2825] hover:border-[#8C7654]"
            >
              {food.label} <span className="text-[#8A8175]">· {food.kcal}</span>
            </button>
          ))}
        </div>

        <form onSubmit={addManual} className="space-y-2 pt-1">
          <div className="text-xs text-[#5C5346]">{isNl ? 'Iets anders?' : 'Something else?'}</div>
          <input
            value={manualLabel}
            onChange={(e) => setManualLabel(e.target.value)}
            placeholder="Bijv. bifana bij de Portugees"
            className="w-full px-3 py-2 rounded-xl bg-white border border-[#DDD4C5] text-xs text-[#2C2825]"
          />
          <div className="flex gap-2">
            <input
              value={manualKcal}
              onChange={(e) => setManualKcal(e.target.value)}
              inputMode="numeric"
              placeholder="kcal"
              className="w-24 px-3 py-2 rounded-xl bg-white border border-[#DDD4C5] text-xs text-[#2C2825]"
            />
            <input
              value={manualProtein}
              onChange={(e) => setManualProtein(e.target.value)}
              inputMode="numeric"
              placeholder="eiwit g"
              className="w-24 px-3 py-2 rounded-xl bg-white border border-[#DDD4C5] text-xs text-[#2C2825]"
            />
            <button id="food-manual-add" type="submit" disabled={!manualLabel.trim() || estimating} className="px-4 py-2 rounded-xl bg-[var(--accent-primary)] text-white text-xs font-medium cursor-pointer disabled:opacity-40 disabled:cursor-default">
              {estimating ? 'Jarvis schat…' : 'Toevoegen'}
            </button>
          </div>
          <p className="text-[11px] text-[#70665A]" aria-live="polite">
            {manualNote || (manualLabel.trim() && !manualKcal.trim() ? 'Geen idee hoeveel? Laat kcal leeg, Jarvis schat het.' : '')}
          </p>
        </form>
      </section>

      <section className="rounded-2xl border border-[#E5DDD0] bg-white p-4 space-y-2">
        <h4 className="text-sm font-medium text-[#2C2825]">{isNl ? 'Vandaag' : 'Today'}</h4>
        {todayEntries.length === 0 && <p className="text-xs text-[#8A8175] italic">{isNl ? 'Nog niets genoteerd.' : 'Nothing yet.'}</p>}
        {todayEntries.map((entry) => (
          <div key={entry.id} className="flex items-center justify-between gap-2 text-xs border-b border-[#F0EBE1] last:border-0 py-1.5">
            <span className="text-[#2C2825] min-w-0 truncate">{entry.label}</span>
            <span className="flex items-center gap-3 shrink-0 text-[#7A7167]">
              {entry.kcal} kcal · {entry.protein} g eiwit
              <button type="button" aria-label={`Verwijder ${entry.label}`} onClick={() => remove(entry.id)} className="font-semibold hover:text-red-700">
                ×
              </button>
            </span>
          </div>
        ))}
      </section>
    </div>
  );
};
