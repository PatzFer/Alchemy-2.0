import React, { useState } from 'react';
import {
  Sparkles,
  CheckCircle2,
  ChevronDown,
  Check,
} from 'lucide-react';
import {
  DailyCheckIn,
  CycleProfile,
  MovementSession,
} from '../../types';
import {
  generateHomeWorkoutSuggestion,
  AVAILABLE_HOME_EQUIPMENT,
  WorkoutDuration,
} from '../../lib/healthUtils';
import { equipmentCategory } from '../../lib/workoutVideos';
import { useCollapsed } from '../../lib/useCollapsed';
import { calculateCycleStatus } from '../../lib/cycleUtils';
import { usesCyclePhases } from '../../lib/cycleInsights';

interface HomeWorkoutGeneratorProps {
  todayCheckIn?: DailyCheckIn;
  cycleProfile?: CycleProfile;
  onLogCompletedWorkout: (session: Partial<MovementSession>) => void;
  lang?: 'nl' | 'en';
  /** Eigen materiaal (bv. "Halters 5 kg") en wat aangevinkt staat; bewaard in Gezondheid. */
  customEquipment?: string[];
  savedSelection?: string[];
  onUpdateEquipment?: (next: { custom: string[]; selected: string[] }) => void;
  onAskJarvis?: (prompt: string) => void;
}

export const HomeWorkoutGenerator: React.FC<HomeWorkoutGeneratorProps> = ({
  todayCheckIn,
  cycleProfile,
  onLogCompletedWorkout,
  lang = 'nl',
  customEquipment = [],
  savedSelection,
  onUpdateEquipment,
  onAskJarvis,
}) => {
  const [newItem, setNewItem] = useState('');
  const [flowOpen, toggleFlow] = useCollapsed('home_flow');
  const equipmentList = [
    ...AVAILABLE_HOME_EQUIPMENT.map((eq) => ({ id: eq.id, label: eq.nameNl, custom: false })),
    ...customEquipment.map((name) => ({ id: `custom:${name}`, label: name, custom: true })),
  ];
  const labelOf = (id: string) => equipmentList.find((e) => e.id === id)?.label || id;
  const isNl = lang === 'nl';
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  const cycleStatus = cycleProfile && usesCyclePhases(cycleProfile)
    ? calculateCycleStatus(cycleProfile, todayStr)
    : undefined;

  // Selected parameters
  const [duration, setDuration] = useState<WorkoutDuration>(15);
  const [selectedEquipment, setSelectedEquipment] = useState<string[]>(savedSelection && savedSelection.length ? savedSelection : [
    'bodyweight',
    'pilates_ring',
  ]);
  const [manualEnergyOverride, setManualEnergyOverride] = useState<
    'good' | 'lower' | 'sick' | 'heavy' | undefined
  >(undefined);

  // Active workout state
  const [currentWorkout, setCurrentWorkout] = useState<ReturnType<
    typeof generateHomeWorkoutSuggestion
  > | null>(null);

  // Completed exercise indices
  const [completedExercises, setCompletedExercises] = useState<number[]>([]);
  const [isLoggedSuccess, setIsLoggedSuccess] = useState(false);

  const effectiveEnergy =
    manualEnergyOverride ||
    (todayCheckIn?.feeling === 'sick'
      ? 'sick'
      : todayCheckIn?.feeling === 'lower' ||
        todayCheckIn?.energy === 'low' ||
        todayCheckIn?.energy === 'very_low'
      ? 'lower'
      : todayCheckIn?.feeling === 'mentally_heavy'
      ? 'heavy'
      : 'good');

  const handleToggleEquipment = (eqId: string) => {
    const next = selectedEquipment.includes(eqId) ? selectedEquipment.filter((id) => id !== eqId) : [...selectedEquipment, eqId];
    setSelectedEquipment(next);
    onUpdateEquipment?.({ custom: customEquipment, selected: next });
  };
  const addItem = () => {
    const name = newItem.trim().slice(0, 40);
    if (!name || customEquipment.some((c) => c.toLowerCase() === name.toLowerCase())) { setNewItem(''); return; }
    const selected = [...selectedEquipment, `custom:${name}`];
    setSelectedEquipment(selected);
    onUpdateEquipment?.({ custom: [...customEquipment, name], selected });
    setNewItem('');
  };
  const removeItem = (name: string) => {
    const selected = selectedEquipment.filter((id) => id !== `custom:${name}`);
    setSelectedEquipment(selected);
    onUpdateEquipment?.({ custom: customEquipment.filter((c) => c !== name), selected });
  };
  const askJarvis = () => {
    const energyWord = effectiveEnergy === 'good' ? 'goede' : effectiveEnergy === 'lower' ? 'wat lagere' : effectiveEnergy === 'sick' ? 'zieke' : 'zware';
    const items = selectedEquipment.map(labelOf).join(', ') || 'enkel mijn eigen lichaam';
    onAskJarvis?.(`Maak een thuisworkout van ${duration} minuten voor iemand met ${energyWord} energie vandaag. Ik heb dit bij de hand: ${items}. Geef per oefening: naam, hoe lang of hoeveel keer, en één korte tip. Hou het haalbaar.`);
  };

  const handleGenerateWorkout = () => {
    // Map selected equipment IDs to names matching healthUtils
    const equipNames: string[] = [...new Set<string>(selectedEquipment.map((id) => {
      if (id === 'pilates_ring') return 'Pilates ring';
      if (id === 'resistance_bands') return 'Resistance bands';
      if (id === 'light_dumbbells') return 'Dumbbells (1-3 kg)';
      if (id.startsWith('custom:')) return equipmentCategory(id.slice(7)) || 'Bodyweight / Mat';
      return 'Bodyweight / Mat';
    }))];

    const mockCheckIn: DailyCheckIn | undefined = manualEnergyOverride
      ? {
          id: `ci-override-${Date.now()}`,
          date: todayStr,
          energy:
            manualEnergyOverride === 'good'
              ? 'good'
              : manualEnergyOverride === 'lower'
              ? 'low'
              : 'very_low',
          feeling:
            manualEnergyOverride === 'sick'
              ? 'sick'
              : manualEnergyOverride === 'heavy'
              ? 'mentally_heavy'
              : manualEnergyOverride === 'lower'
              ? 'lower'
              : 'good',
          timestamp: new Date().toISOString(),
        }
      : todayCheckIn;

    const workout = generateHomeWorkoutSuggestion({
      durationMinutes: duration,
      selectedEquipment: equipNames,
      energyCheckIn: mockCheckIn,
      cycleProfile,
    });
    setCurrentWorkout(workout);
    setCompletedExercises([]);
    setIsLoggedSuccess(false);
  };

  const handleToggleExercise = (idx: number) => {
    setCompletedExercises((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const handleMarkWorkoutFinished = () => {
    if (!currentWorkout) return;

    onLogCompletedWorkout({
      id: `hw-${Date.now()}`,
      date: todayStr,
      title: currentWorkout.title,
      type: 'pilates',
      activityType: 'home_workout',
      plannedDurationMins: currentWorkout.durationMinutes,
      actualDurationMins: currentWorkout.durationMinutes,
      completed: true,
      perceivedExertion: 'pleasantly_challenged',
      exercises: currentWorkout.exercises.map((e) => ({
        name: e.name,
        sets: 3,
        reps: e.setsRepsOrDuration,
        notes: e.description,
      })),
      equipment: currentWorkout.equipmentNeeded,
      notes: currentWorkout.contextualNote,
    });

    setIsLoggedSuccess(true);
  };

  return (
    <div id="home-flow" className={`bg-[#FFFFFF] border border-[#E8E2D6] rounded-3xl p-6 sm:p-7 shadow-xs space-y-6 ${flowOpen ? '' : 'is-collapsed'}`}>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#F0EBE1] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] uppercase tracking-widest text-[#8C7654] font-medium font-serif">
              {isNl ? 'Thuisbeweging op maat' : 'Home Movement'}
            </span>
            <span className="w-1 h-1 rounded-full bg-[#C5A880]" />
            <span className="text-[10px] text-[#7A7167]">
              {isNl ? 'Afgestemd op je energie' : 'Energy aware'}
            </span>
          </div>
          <button type="button" id="home-flow-toggle" onClick={toggleFlow} aria-expanded={flowOpen} className="mt-1 flex items-center gap-1.5 text-left text-xl font-serif text-[#2C2825]">
            <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${flowOpen ? '' : '-rotate-90'}`} />
            {isNl ? 'Wat kan ik vandaag thuis doen?' : 'What can I do at home today?'}
          </button>
        </div>

        {/* Quick Trigger Button (Mobile First) */}
        <button
          type="button"
          onClick={() => { if (!flowOpen) toggleFlow(); handleGenerateWorkout(); }}
          className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-[#2C2825] text-[#FAF8F3] text-xs font-medium hover:bg-[#1A1816] transition cursor-pointer shadow-xs min-h-[44px]"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#C5A880]" />
          <span>{isNl ? 'Maak een thuisflow' : 'Generate Home Flow'}</span>
        </button>
      </div>

      {/* Contextual Context Banner: Check-in + Cycle */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#FAF8F4] border border-[#ECE5D8] text-xs">
        <div className="flex items-center gap-2 text-[#6A6054]">
          <span className="w-2 h-2 rounded-full bg-[#8C7654]" />
          {todayCheckIn ? (
            <span className="text-[#3E3832]">
              {isNl ? 'Check-in vandaag:' : 'Today check-in:'}{' '}
              <strong>{({ very_low: 'heel weinig', low: 'weinig', normal: 'normale', good: 'goede', high: 'veel' } as Record<string, string>)[todayCheckIn.energy || 'normal'] || 'normale'} energie</strong>
            </span>
          ) : (
            <span className="text-[#8C8377] italic">
              {isNl ? 'Nog geen check-in vanmorgen (neutraal)' : 'No morning check-in yet'}
            </span>
          )}

          {cycleStatus && (
            <span className="text-[11px] text-[#7A7167] bg-[#F7F4EE] px-2.5 py-0.5 rounded-full border border-[#E8E2D6]">
              {cycleStatus.activePhase} {isNl ? 'fase' : 'phase'} ({isNl ? 'dag' : 'day'}{' '}
              {cycleStatus.cycleDay})
            </span>
          )}
        </div>

        {/* Manual Energy sensitivity selector */}
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] text-[#8C8377]">
            {isNl ? 'Voel je je anders?' : 'Override:'}
          </span>
          {(['good', 'lower', 'sick', 'heavy'] as const).map((lvl) => {
            const labels = {
              good: '🙂 Goed',
              lower: '😐 Lager',
              sick: '🤒 Ziek',
              heavy: '😔 Zwaar',
            };
            const isSelected = effectiveEnergy === lvl;
            return (
              <button
                key={lvl}
                type="button"
                onClick={() => setManualEnergyOverride(lvl)}
                className={`text-[10px] px-2 py-1 rounded-lg border transition cursor-pointer ${
                  isSelected
                    ? 'bg-[#2C2825] text-[#FAF8F3] border-[#2C2825] font-medium'
                    : 'bg-[#FFFFFF] text-[#6A6054] border-[#DED6C7] hover:bg-[#F2ECE1]'
                }`}
              >
                {labels[lvl]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Parameter Controls: Duration & Equipment */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        {/* Duration selector */}
        <div className="space-y-2">
          <label className="block text-xs font-semibold uppercase tracking-wider text-[#6A6054]">
            {isNl ? 'Hoeveel tijd heb je?' : 'Available Duration'}
          </label>
          <div className="grid grid-cols-5 gap-1.5">
            {([5, 10, 15, 20, 30] as WorkoutDuration[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setDuration(m)}
                className={`py-2 px-1 rounded-xl text-xs font-medium border text-center transition cursor-pointer min-h-[44px] flex flex-col items-center justify-center ${
                  duration === m
                    ? 'bg-[#2C2825] text-[#FAF8F3] border-[#2C2825] shadow-xs'
                    : 'bg-[#FFFFFF] text-[#6A6054] border-[#DED6C7] hover:bg-[#F2ECE1]'
                }`}
              >
                <span>{m}</span>
                <span className="text-[9px] opacity-80">min</span>
              </button>
            ))}
          </div>
        </div>

        {/* Equipment Selector */}
        <div className="space-y-2">
          <label className="block text-xs font-semibold uppercase tracking-wider text-[#6A6054]">
            {isNl ? 'Wat heb je bij de hand?' : 'Available Equipment'}
          </label>
          <div className="grid grid-cols-2 gap-2">
            {equipmentList.map((eq) => {
              const isChecked = selectedEquipment.includes(eq.id);
              return (
                <button
                  key={eq.id}
                  type="button"
                  title={eq.label}
                  onClick={() => handleToggleEquipment(eq.id)}
                  className={`px-3 py-2 rounded-xl text-xs font-medium border flex items-center justify-between transition cursor-pointer min-h-[44px] ${
                    isChecked
                      ? 'bg-[#FAF6EE] text-[#2C2825] border-[#8C7654]'
                      : 'bg-[#FFFFFF] text-[#7A7167] border-[#DED6C7] hover:bg-[#FAF8F4]'
                  }`}
                >
                  <span className="truncate">{eq.label}</span>
                  {eq.custom && (
                    <span role="button" tabIndex={0} aria-label={`${eq.label} weghalen`} className="equip-remove ml-auto mr-1 px-1 text-[#9E958B]"
                      onClick={(e) => { e.stopPropagation(); if (window.confirm(`"${eq.label}" weghalen uit je materiaal?`)) removeItem(eq.label); }}>×</span>
                  )}
                  <span
                    className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 ml-1.5 ${
                      isChecked
                        ? 'bg-[#2C2825] border-[#2C2825] text-[#FAF8F3]'
                        : 'border-[#C8C0B2]'
                    }`}
                  >
                    {isChecked && <Check className="w-3 h-3" />}
                  </span>
                </button>
              );
            })}
          </div>
          {onUpdateEquipment && (
            <div className="flex gap-2">
              <input id="equip-new" value={newItem} onChange={(e) => setNewItem(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addItem(); } }}
                placeholder="Nieuw materiaal, bv. halters 5 kg" className="min-w-0 flex-1 rounded-xl border border-[#DED6C7] bg-white px-3 py-2 text-xs text-[#2C2825]" />
              <button type="button" id="equip-add" onClick={addItem} disabled={!newItem.trim()} className="rounded-xl bg-[#2C2825] px-3 py-2 text-xs text-[#FAF8F3] disabled:opacity-50">Toevoegen</button>
            </div>
          )}
          {onAskJarvis && (
            <button type="button" id="equip-ask-jarvis" onClick={askJarvis} className="text-[11px] text-[#8C7654] underline">
              Laat Jarvis een workout maken met al dit materiaal
            </button>
          )}
        </div>
      </div>

      {/* Output Workout Display */}
      {currentWorkout && (
        <div className="pt-4 border-t border-[#F0EBE1] space-y-4 animate-fade-in">
          <div className="p-4 rounded-2xl bg-[#FAF8F4] border border-[#E8E1D3] space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={`text-[10px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                    currentWorkout.isRestRecommended
                      ? 'bg-[#FEE2E2] text-[#991B1B]'
                      : 'bg-[#EAE4D8] text-[#554C40]'
                  }`}
                >
                  {currentWorkout.intensity}
                </span>
                <span className="text-xs text-[#7A7167]">
                  {currentWorkout.durationMinutes} min • {currentWorkout.equipmentNeeded.join(', ')}
                </span>
              </div>

              {/* Progress counter */}
              {!currentWorkout.isRestRecommended && (
                <span className="text-xs text-[#8C7654] font-medium">
                  {completedExercises.length} / {currentWorkout.exercises.length}{' '}
                  {isNl ? 'oefeningen afgerond' : 'exercises completed'}
                </span>
              )}
            </div>

            <h4 className="text-lg font-serif text-[#2C2825]">{currentWorkout.title}</h4>
            <p className="text-xs text-[#6A6054] font-light leading-relaxed">
              {currentWorkout.contextualNote}
            </p>
          </div>

          {/* Exercise List */}
          <div className="space-y-2.5">
            {currentWorkout.exercises.map((ex, idx) => {
              const isChecked = completedExercises.includes(idx);
              return (
                <div
                  key={ex.id}
                  onClick={() => handleToggleExercise(idx)}
                  className={`p-3.5 rounded-2xl border transition cursor-pointer flex items-start gap-3 ${
                    isChecked
                      ? 'bg-[#F4F1EA] border-[#D6CDBC] text-[#7A7167]'
                      : 'bg-[#FFFFFF] border-[#E8E2D6] hover:border-[#8C7654]'
                  }`}
                >
                  <div
                    className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 transition ${
                      isChecked
                        ? 'bg-[#2C2825] border-[#2C2825] text-[#FAF8F3]'
                        : 'border-[#C8C0B2] bg-[#FAF8F3]'
                    }`}
                  >
                    {isChecked && <Check className="w-3.5 h-3.5" />}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <h5
                        className={`text-xs font-medium ${
                          isChecked ? 'line-through text-[#8C8377]' : 'text-[#2C2825]'
                        }`}
                      >
                        {ex.name}
                      </h5>
                      <span className="text-[11px] font-mono text-[#8C7654] shrink-0">
                        {ex.setsRepsOrDuration}
                      </span>
                    </div>

                    <p className="text-[11px] text-[#7A7167] font-light mt-0.5 leading-relaxed">
                      {ex.description}
                    </p>

                    <div className="flex items-center gap-2 mt-1.5 text-[10px] text-[#8C8377]">
                      <span className="bg-[#FAF8F3] px-2 py-0.5 rounded border border-[#ECE5D8]">
                        {ex.equipment}
                      </span>
                      <span>•</span>
                      <span>{ex.targetMuscle}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Log Workout Button (Mobile First) */}
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3">
            <span className="text-xs text-[#7A7167] font-light">
              {isNl
                ? 'Sla deze sessie op in je bewegingslogboek om je continuïteit bij te houden.'
                : 'Save this session to movement history to reflect your consistency.'}
            </span>

            <button
              type="button"
              disabled={isLoggedSuccess}
              onClick={handleMarkWorkoutFinished}
              className={`w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-medium transition cursor-pointer min-h-[44px] ${
                isLoggedSuccess
                  ? 'bg-[#EAE4D8] text-[#554C40] cursor-default'
                  : 'bg-[#2C2825] text-[#FAF8F3] hover:bg-[#1A1816] shadow-xs'
              }`}
            >
              {isLoggedSuccess ? (
                <>
                  <Check className="w-4 h-4 text-[#7E694E]" />
                  <span>{isNl ? '✓ Opgeslagen in Historie' : '✓ Saved to History'}</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4 text-[#C5A880]" />
                  <span>{isNl ? '✓ Workout voltooid' : '✓ Workout completed'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
