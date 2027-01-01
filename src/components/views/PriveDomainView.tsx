import { NotebookView } from './NotebookView';
import type { NotebookPage } from '../../lib/notebook';
import { checkInOn } from '../../lib/checkIn';
import React, { useState } from 'react';
import { useHistoryState } from '../../lib/useHistoryState';
import {
  Heart,
  User,
  Utensils,
  Shirt,
  Target,
  Clock,
  Sparkles,
  Calendar,
  CheckCircle2,
  Circle,
  Plus,
  ArrowRight,
  Trash2,
  Smile,
  Droplet,
  Lightbulb,
  Archive,
  Briefcase,
  Moon,
  ArrowLeft,
  Bell,
  BellOff,
  PenLine,
} from 'lucide-react';
import {
  LifeProfile,
  PersonalStyleState,
  NutritionState,
  CycleProfile,
  DailyCheckIn,
  Task,
  CalendarEvent,
  WellbeingState,
  Goal,
  Language,
  RoutineItem,
  FoundationFoodProfile,
  FoundationPersonalStyling,
  IntegrationsState,
  Idea,
} from '../../types';
import { RhythmView } from './RhythmView';
import type { WeekRange, WeekReview } from '../../lib/weekReview';
import type { DailyRitual } from '../../lib/dailyRitual';
import type { DailyIntention } from '../../types';
import { PersonalGoalsPanel } from '../goals/PersonalGoalsPanel';
import { addWaterBottles } from '../../lib/todayDashboard';
import { checkInSummary, rhythmOverview } from '../../lib/checkIn';
import { formatSleepDuration } from '../../lib/healthUtils';
import { getLocalCalendarDateString } from '../../lib/calendarDate';
import { WellbeingView } from './WellbeingView';
import { MealsAndMenuPlanningView } from '../meals/MealsAndMenuPlanningView';
import { localDateKey, type MealsPersonalContext } from '../meals/FoodDayPanel';
import { totalsForDay, latestWeightKg } from '../../lib/nutritionTargets';
import { latestMeasurementOf, shapeNotice } from '../../lib/styleGuide';
import { StylingView } from '../styling/StylingView';
import { getMoonPhase } from '../../lib/moonPhase';
import { calculateWaterStats } from '../../lib/healthUtils';
import { RemindersPanel } from '../reminders/RemindersPanel';
import type { LifeReminderState } from '../../lib/lifeReminders';

const MOODS: { id: NonNullable<Idea['mood']>; emoji: string; label: string }[] = [
  { id: 'down', emoji: '😔', label: 'Down' },
  { id: 'neutral', emoji: '😐', label: 'Neutraal' },
  { id: 'blij', emoji: '😊', label: 'Blij' },
];

/** '22 dec · 14:17' (met uur als het bekend is). */
function thoughtWhen(createdAt?: string): string {
  if (!createdAt) return '';
  const hasTime = createdAt.includes('T');
  const d = hasTime ? new Date(createdAt) : new Date(`${createdAt}T12:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  const day = d.toLocaleDateString('nl-BE', { day: 'numeric', month: 'short' });
  return hasTime ? `${day} · ${d.toLocaleTimeString('nl-BE', { hour: '2-digit', minute: '2-digit' })}` : day;
}

export type PriveSubTab =
  | 'overview'
  | 'rhythm'
  | 'wellbeing'
  | 'nutrition'
  | 'style'
  | 'goals'
  | 'notes'
  | 'routines'
  | 'reminders'
;

interface PriveDomainViewProps {
  lifeReminders?: LifeReminderState;
  onUpdateLifeReminders?: (next: LifeReminderState) => void;
  /** Private thoughts and notes (from Quick Capture or moved out of Mariluna). */
  ideas?: Idea[];
  onSaveIdea?: (idea: Partial<Idea>) => void;
  notebook?: NotebookPage[];
  onUpdateNotebook?: (pages: NotebookPage[]) => void;
  onArchiveIdea?: (ideaId: string) => void;
  onDeleteIdea?: (ideaId: string) => void;
  initialSubTab?: PriveSubTab;
  lifeProfile: LifeProfile;
  onUpdateProfile: (profile: LifeProfile) => void;
  personalStyle: PersonalStyleState;
  onUpdateStyle: (style: PersonalStyleState) => void;
  nutrition: NutritionState;
  onUpdateNutrition: (nutrition: NutritionState) => void;
  cycleProfile: CycleProfile;
  onUpdateCycleProfile: (profile: CycleProfile) => void;
  dailyCheckIns: DailyCheckIn[];
  onSaveDailyCheckIn: (checkIn: DailyCheckIn) => void;
  tasks: Task[];
  onToggleTask?: (taskId: string) => void;
  onSaveTask?: (task: Partial<Task>) => void;
  onDeleteTask?: (taskId: string) => void;
  calendarEvents: CalendarEvent[];
  onAddCalendarEvent?: (event: Partial<CalendarEvent>) => void;
  wellbeing: WellbeingState;
  onUpdateWellbeing: (updater: (prev: WellbeingState) => WellbeingState) => void;
  goals: Goal[];
  onSaveGoal?: (goal: Partial<Goal>) => void;
  onDeleteGoal?: (goalId: string) => void;
  onToggleMilestone?: (goalId: string, milestoneId: string) => void;
  onOpenAssistantWithPrompt: (prompt: string) => void;
  onSelectTab?: (tab: any) => void;
  lang?: Language;
  foodProfile?: FoundationFoodProfile;
  foundationStyling?: FoundationPersonalStyling;
  onUpdateFoundationStyling?: (styling: FoundationPersonalStyling) => void;
  onUpdateFoodProfile?: (profile: FoundationFoodProfile) => void;
  personalBasics?: { age?: number; heightMeters?: number; weightKg?: number };
  integrations?: IntegrationsState;
  /** Opent de ene dagelijkse check-in. */
  onOpenCheckIn?: (date?: string) => void;
  weekReviews?: WeekReview[];
  dailyRituals?: DailyRitual[];
  intentions?: DailyIntention[];
  onOpenWeekReview?: (range?: WeekRange, existing?: WeekReview) => void;
}

export const PriveDomainView: React.FC<PriveDomainViewProps> = ({
  initialSubTab = 'overview',
  lifeProfile,
  onUpdateProfile,
  personalStyle,
  onUpdateStyle,
  nutrition,
  onUpdateNutrition,
  cycleProfile,
  onUpdateCycleProfile,
  dailyCheckIns,
  onSaveDailyCheckIn,
  ideas = [],
  onSaveIdea,
  notebook = [],
  onUpdateNotebook,
  onArchiveIdea,
  onDeleteIdea,
  lifeReminders,
  onUpdateLifeReminders,
  tasks,
  onToggleTask,
  onSaveTask,
  onDeleteTask,
  calendarEvents,
  onAddCalendarEvent,
  wellbeing,
  onUpdateWellbeing,
  goals,
  onSaveGoal,
  onDeleteGoal,
  onToggleMilestone,
  onOpenAssistantWithPrompt,
  onSelectTab,
  lang = 'nl',
  foodProfile,
  foundationStyling,
  onUpdateFoundationStyling,
  onUpdateFoodProfile,
  personalBasics,
  integrations,
  onOpenCheckIn,
  weekReviews,
  dailyRituals = [],
  intentions = [],
  onOpenWeekReview,
}) => {
  const isNl = lang === 'nl';
  const [storedSubTab, setActiveSubTab] = useHistoryState<string>('prive', initialSubTab);
  // Het oude tabblad Cyclus heet nu Ritme.
  const activeSubTab = storedSubTab === 'cycle' ? 'rhythm' : storedSubTab;

  React.useEffect(() => {
    // 'overview' is de standaard: dan niet overschrijven wat de geschiedenis al zegt
    // (bv. vanuit een seintje meteen naar Styling).
    if (initialSubTab && initialSubTab !== 'overview') {
      setActiveSubTab(initialSubTab);
    }
  }, [initialSubTab]);
  React.useEffect(() => {
    const onGoto = (e: Event) => {
      const sub = (e as CustomEvent<{ prive?: string }>).detail?.prive;
      if (sub) setActiveSubTab(sub);
    };
    window.addEventListener('alchemy-goto', onGoto);
    return () => window.removeEventListener('alchemy-goto', onGoto);
  }, []);

  const localNow = new Date();
  const todayStr = `${localNow.getFullYear()}-${String(localNow.getMonth() + 1).padStart(2, '0')}-${String(localNow.getDate()).padStart(2, '0')}`;
  const personalTasks = tasks.filter((t) => t.realm === 'personal');
  const todayPersonalTasks = personalTasks.filter((t) => t.status !== 'completed' && (!t.dueDate || t.dueDate <= todayStr));
  const personalEvents = calendarEvents
    .filter((e) => e.realm === 'personal' && e.date >= todayStr)
    .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));
  const personalGoals = goals.filter((g) => g.realm === 'personal');

  const rhythm = rhythmOverview(dailyCheckIns, todayStr, 7);
  const mealsPersonal: MealsPersonalContext = {
    age: personalBasics?.age,
    heightMeters: personalBasics?.heightMeters,
    fallbackWeightKg: personalBasics?.weightKg,
    progressLogs: wellbeing.progressLogs,
    movement: wellbeing.movementHistory,
    checkIns: dailyCheckIns,
    symptomLogs: cycleProfile.symptomLogs,
  };
  const todayCheckIn = checkInOn(dailyCheckIns, todayStr);
  const waterStats = calculateWaterStats(wellbeing.waterTracker, todayStr);

  // Forms for Routines & Commitments
  const [thoughtText, setThoughtText] = useState('');
  const [thoughtMood, setThoughtMood] = useState<Idea['mood']>();
  const [newRoutineTitle, setNewRoutineTitle] = useState('');
  const [newRoutineTime, setNewRoutineTime] = useState<RoutineItem['timeOfDay']>('morning');
  const [newRoutineDuration, setNewRoutineDuration] = useState(30);


  const handleAddRoutine = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoutineTitle.trim()) return;
    const newItem: RoutineItem = {
      id: 'r-' + Date.now(),
      title: newRoutineTitle.trim(),
      timeOfDay: newRoutineTime,
      durationMinutes: Number(newRoutineDuration),
      recurrence: 'permanent',
      realm: 'personal',
    };
    onUpdateProfile({
      ...lifeProfile,
      routines: [...lifeProfile.routines, newItem],
    });
    setNewRoutineTitle('');
  };

  const handleRemoveRoutine = (id: string) => {
    onUpdateProfile({
      ...lifeProfile,
      routines: lifeProfile.routines.filter((r) => r.id !== id),
    });
  };

  return (
    <div className="space-y-7 pb-24 text-[var(--text-primary)]">
      <header className="rounded-3xl border border-[#39776D] bg-gradient-to-br from-[#245047] via-[#172F2B] to-[#111F1D] text-[#F0EBDD] p-5 shadow-xs">
        {activeSubTab === 'overview' ? (
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="font-serif text-2xl font-normal tracking-tight">Privé</h1>
              <p className="mt-1 text-xs text-[#B8D1C7]">Je eigen plek. Mariluna kijkt hier niet mee.</p>
            </div>
            <button type="button" onClick={() => onOpenAssistantWithPrompt('Help me reflecteren op mijn persoonlijke balans, energie en welzijn van deze week.')}
              className="flex shrink-0 items-center gap-1.5 rounded-full border border-[#39776D] bg-[#245047] px-3 py-1.5 text-xs font-medium hover:border-[var(--accent-secondary)] cursor-pointer">
              <Sparkles className="h-3.5 w-3.5 text-[var(--accent-secondary)]" /> Reflectie
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <button type="button" id="prive-back" onClick={() => setActiveSubTab('overview')} aria-label="Terug naar Privé" className="rounded-full border border-[#39776D] p-2 hover:bg-[#245047] cursor-pointer"><ArrowLeft className="h-4 w-4" /></button>
            <h1 className="font-serif text-2xl font-normal tracking-tight">{({ overview: 'Privé', rhythm: 'Ritme', wellbeing: 'Gezondheid', nutrition: 'Voeding', style: 'Stijl & kledingcheck', goals: 'Doelen', notes: 'Gedachten', notebook: 'Kladblok', routines: 'Routines', reminders: 'Onthoud ik' } as Record<string, string>)[activeSubTab] ?? 'Privé'}</h1>
          </div>
        )}
      </header>

      {/* ============================================================ */}
      {/* 1. OVERVIEW (Personal Command Center)                         */}
      {/* ============================================================ */}
      {activeSubTab === 'overview' && (
        <div className="space-y-4" id="prive-kast">
          {(() => {
            const notice = shapeNotice(
              personalStyle,
              latestMeasurementOf(wellbeing.bodyMeasurementHistory),
              latestWeightKg(wellbeing.progressLogs, personalBasics?.weightKg),
              wellbeing.progressLogs,
            );
            if (!notice) return null;
            return (
              <div
                onClick={() => setActiveSubTab('style')}
                className="p-4 rounded-2xl border border-[var(--accent-secondary)] bg-[var(--surface-2)] cursor-pointer space-y-1"
              >
                <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
                  <Shirt className="w-4 h-4 text-[var(--accent-secondary)]" />
                  <span>Styling</span>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">{notice.message}</p>
              </div>
            );
          })()}
          <div className="grid grid-cols-2 gap-3" id="prive-shelves">
            {([
              { id: 'wellbeing', label: 'Gezondheid', hint: `water ${waterStats.todayBottles}/${waterStats.targetBottles} · bewegen · gewicht`, icon: Heart },
              { id: 'rhythm', label: 'Ritme', hint: 'check-ins en kaarten', icon: Moon },
              { id: 'style', label: 'Stijl & kledingcheck', hint: 'wat je flatteert', icon: Shirt },
              { id: 'nutrition', label: 'Voeding', hint: 'recepten, weekmenu', icon: Utensils },
              { id: 'goals', label: 'Doelen', hint: 'wat je wil bereiken', icon: Target },
              { id: 'notebook', label: 'Kladblok', hint: notebook.length ? `${notebook.length} ${notebook.length === 1 ? 'blad' : 'bladen'}` : 'gewoon schrijven, ook met je pen', icon: PenLine },
              { id: 'notes', label: 'Gedachten', hint: `${ideas.filter((idea) => idea.realm === 'personal' && idea.status !== 'archived').length} bewaard`, icon: Lightbulb },
              { id: 'routines', label: 'Routines', hint: `${lifeProfile.routines.length} vaste dingen`, icon: User },
              { id: 'reminders', label: 'Onthoud ik', hint: 'datums, verzekeringen', icon: Bell },
            ] as { id: string; label: string; hint: string; icon: React.FC<{ className?: string }> }[]).map((t) => (
              <button key={t.id} type="button" data-shelf={t.id} onClick={() => { setActiveSubTab(t.id); window.scrollTo({ top: 0 }); }}
                className="flex flex-col items-start gap-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4 text-left hover:border-[#7FA88F] cursor-pointer">
                <t.icon className="h-4 w-4 text-[#7FA88F]" />
                <span className="text-sm font-medium text-[var(--text-primary)]">{t.label}</span>
                <span className="text-[11px] text-[var(--text-secondary)]">{t.hint}</span>
              </button>
            ))}
          </div>
          <p className="px-2 text-center text-[11px] text-[var(--text-muted)]">Water en je check-in staan elke dag op Vandaag. Hier bewaar je de rest.</p>
        </div>
      )}

      {activeSubTab === 'notebook' && (
        <NotebookView pages={notebook} onUpdatePages={(p) => onUpdateNotebook?.(p)} onSaveIdea={onSaveIdea} onSaveTask={onSaveTask} personalStyle={personalStyle} onUpdateStyle={onUpdateStyle} />
      )}

      {activeSubTab === 'notes' && (
        <div className="space-y-4">
          {(() => {
            const privateThoughts = ideas
              .filter((idea) => idea.realm === 'personal' && idea.status !== 'archived')
              .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
            return (
              <div className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] space-y-3 shadow-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-serif text-[var(--text-primary)]">
                    <Lightbulb className="w-4 h-4 text-[var(--accent-secondary)]" />
                    <span>{isNl ? 'Gedachten & notities' : 'Thoughts & notes'}</span>
                  </div>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--surface-2)] text-[var(--text-secondary)]">{privateThoughts.length}</span>
                </div>
                <form id="thought-form" className="flex flex-wrap gap-2" onSubmit={(e) => {
                  e.preventDefault();
                  const text = thoughtText.trim();
                  if (!text) return;
                  const [first, ...rest] = text.split('\n');
                  onSaveIdea?.({ title: first.slice(0, 120), content: rest.join('\n').trim() || (first.length > 120 ? text : ''), realm: 'personal', status: 'raw', createdAt: new Date().toISOString(), ...(thoughtMood ? { mood: thoughtMood } : {}) });
                  setThoughtText('');
                  setThoughtMood(undefined);
                }}>
                  <input id="thought-input" value={thoughtText} onChange={(e) => setThoughtText(e.target.value)} maxLength={500}
                    placeholder="Wat zit er in je hoofd?" aria-label="Nieuwe gedachte"
                    className="min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]" />
                  <div className="flex items-center gap-1" role="group" aria-label="Hoe voel je je?">
                    {MOODS.map((m) => (
                      <button key={m.id} type="button" data-mood={m.id} aria-pressed={thoughtMood === m.id} title={m.label}
                        onClick={() => setThoughtMood((cur) => (cur === m.id ? undefined : m.id))}
                        className={`rounded-xl border px-2 py-1.5 text-base cursor-pointer ${thoughtMood === m.id ? 'border-[#7FA88F] bg-[var(--surface-2)]' : 'border-[var(--border-subtle)] opacity-70'}`}>{m.emoji}</button>
                    ))}
                  </div>
                  <button type="submit" disabled={!thoughtText.trim()} className="rounded-xl bg-[#7FA88F] px-4 py-2 text-xs font-semibold text-[#14201B] disabled:opacity-40 cursor-pointer">Bewaar</button>
                </form>
                {privateThoughts.length === 0 ? (
                  <p className="text-xs italic text-[var(--text-secondary)] text-center py-3">
                    {isNl ? 'Nog niets. Typ hierboven een gedachte en tik op Bewaar. Alleen jij ziet dit, Mariluna kijkt niet mee.' : 'Nothing yet.'}
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {privateThoughts.slice(0, 8).map((idea) => (
                      <li key={idea.id} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-2)] p-3 space-y-2">
                        <div>
                          <div className="mb-0.5 flex items-center gap-1.5 text-[10px] text-[var(--text-muted)]">
                            {idea.mood && <span className="text-sm leading-none">{MOODS.find((m) => m.id === idea.mood)?.emoji}</span>}
                            <span className="thought-when">{thoughtWhen(idea.createdAt)}</span>
                          </div>
                          <div className="text-xs font-medium text-[var(--text-primary)]">{idea.title}</div>
                          {idea.content && <p className="text-[11px] text-[var(--text-secondary)] whitespace-pre-wrap line-clamp-3">{idea.content}</p>}
                        </div>
                        <div className="flex flex-wrap gap-1.5 text-[11px]">
                          {onSaveTask && <button
                            type="button"
                            onClick={() => {
                              const today = getLocalCalendarDateString();
                              onSaveTask?.({
                                id: 't-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
                                title: idea.title.slice(0, 200),
                                description: idea.content || '',
                                realm: 'personal',
                                category: 'personal',
                                priority: 'medium',
                                estimatedDuration: 30,
                                recurring: 'none',
                                status: 'todo',
                                subtasks: [],
                                dueDate: today,
                                createdAt: today,
                              });
                              onSaveIdea?.({ id: idea.id, status: 'archived', convertedToType: 'task' });
                            }}
                            className="px-2 py-1 rounded-lg border border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--accent-secondary)] flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3 h-3" /> {isNl ? 'Maak taak' : 'Make task'}
                          </button>}
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(isNl ? `"${idea.title}" naar Mariluna verplaatsen?` : `Move "${idea.title}" to Mariluna?`)) {
                                onSaveIdea?.({ id: idea.id, realm: 'mariluna' });
                              }
                            }}
                            className="px-2 py-1 rounded-lg border border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--accent-secondary)] flex items-center gap-1 cursor-pointer"
                          >
                            <Briefcase className="w-3 h-3" /> {isNl ? 'Naar Mariluna' : 'To Mariluna'}
                          </button>
                          {onArchiveIdea && (
                            <button
                              type="button"
                              onClick={() => onArchiveIdea(idea.id)}
                              className="px-2 py-1 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center gap-1 cursor-pointer"
                              title={isNl ? 'Archiveren' : 'Archive'}
                            >
                              <Archive className="w-3 h-3" /> {isNl ? 'Archiveren' : 'Archive'}
                            </button>
                          )}
                          {onDeleteIdea && (
                            <button
                              type="button"
                              onClick={() => { if (window.confirm('Deze gedachte echt verwijderen? Dit kan je niet terugdraaien.')) onDeleteIdea(idea.id); }}
                              className="thought-delete px-2 py-1 rounded-lg text-[var(--text-secondary)] hover:text-[var(--status-danger)] flex items-center gap-1 cursor-pointer"
                              title="Verwijderen"
                            >
                              <Trash2 className="w-3 h-3" /> Verwijderen
                            </button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })()}
        </div>
      )}

      {/* ============================================================ */}
      {/* 2. RITME (maan + check-ins, geen cyclusfases)                  */}
      {/* ============================================================ */}
      {activeSubTab === 'rhythm' && (
        <RhythmView
          wellbeing={wellbeing}
          onUpdateWellbeing={onUpdateWellbeing}
          dailyRituals={dailyRituals}
          intentions={intentions}
          weekReviews={weekReviews}
          onOpenWeekReview={onOpenWeekReview}
          dailyCheckIns={dailyCheckIns}
          onOpenCheckIn={onOpenCheckIn}
          onOpenAssistantWithPrompt={onOpenAssistantWithPrompt}
        />
      )}

      {/* ============================================================ */}
      {/* 3. GEZONDHEID & WELZIJN (Embeds WellbeingView seamlessly)     */}
      {/* ============================================================ */}
      {activeSubTab === 'wellbeing' && (
        <WellbeingView
          wellbeing={wellbeing}
          onUpdateWellbeing={onUpdateWellbeing}
          onOpenAssistantWithPrompt={onOpenAssistantWithPrompt}
          personalStyle={personalStyle}
          onUpdateStyle={onUpdateStyle}
          dailyCheckIns={dailyCheckIns}
          onSaveDailyCheckIn={onSaveDailyCheckIn}
          cycleProfile={cycleProfile}
          nutrition={nutrition}
          onUpdateNutrition={onUpdateNutrition}
          foodProfile={foodProfile}
          onUpdateFoodProfile={onUpdateFoodProfile}
          mealsPersonal={mealsPersonal}
          calendarEvents={calendarEvents}
          integrations={integrations}
        />
      )}

      {/* ============================================================ */}
      {/* 4. MAALTIJDEN & MENUPLANNING                                  */}
      {/* ============================================================ */}
      {activeSubTab === 'nutrition' && (
        <MealsAndMenuPlanningView
          nutrition={nutrition}
          onUpdateNutrition={onUpdateNutrition}
          foodProfile={foodProfile}
          calendarEvents={calendarEvents}
          onOpenAssistantWithPrompt={onOpenAssistantWithPrompt}
          onUpdateFoodProfile={onUpdateFoodProfile}
          personal={mealsPersonal}
          lang={lang}
        />
      )}

      {/* ============================================================ */}
      {/* 5. PERSONAL STYLING 2.0                                       */}
      {/* ============================================================ */}
      {activeSubTab === 'style' && (
        <StylingView
          personalStyle={personalStyle}
          onUpdateStyle={onUpdateStyle}
          foundationStyling={foundationStyling}
          wellbeing={wellbeing}
          heightMeters={personalBasics?.heightMeters}
          fallbackWeightKg={personalBasics?.weightKg}
          onOpenAssistantWithPrompt={onOpenAssistantWithPrompt}
        />
      )}

      {/* ============================================================ */}
      {/* 6. DOELEN (Personal Goals)                                    */}
      {/* ============================================================ */}
      {activeSubTab === 'goals' && onSaveGoal && (
        <PersonalGoalsPanel
          goals={personalGoals}
          onSave={onSaveGoal}
          onDelete={onDeleteGoal}
          onToggleMilestone={onToggleMilestone}
          track={{
            today: getLocalCalendarDateString(),
            progressLogs: wellbeing.progressLogs,
            movement: wellbeing.movementHistory,
            stepsToday: integrations?.healthConnect?.stepsToday ?? integrations?.healthConnect?.todaySteps,
            stepsDate: integrations?.healthConnect?.stepsDate,
          }}
        />
      )}

      {/* ============================================================ */}
      {/* 7. ROUTINES & LEVENSSTRUCTUUR                                */}
      {/* ============================================================ */}
      {activeSubTab === 'reminders' && onUpdateLifeReminders && (
        <RemindersPanel realm="personal" state={lifeReminders || {}} onChange={onUpdateLifeReminders} />
      )}

      {activeSubTab === 'routines' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-serif text-xl font-normal text-[var(--text-primary)]">
                  {isNl ? 'Vaste Rituelen & Levensstructuur' : 'Daily Rituals & Structure'}
                </h2>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  {isNl ? 'Routines die je dag dragen en rust inbouwen.' : 'Rituals that ground your day with spaciousness.'}
                </p>
              </div>
            </div>

            {/* Existing Routines */}
            <div className="space-y-2">
              {lifeProfile.routines.map((routine) => (
                <div
                  key={routine.id}
                  className="p-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border-subtle)] flex items-center justify-between text-xs"
                >
                  <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                    <Clock className="w-3.5 h-3.5 shrink-0 text-[var(--accent-secondary)]" />
                    <span className="font-medium text-[var(--text-primary)]">{routine.title}</span>
                    <select value={routine.timeOfDay} aria-label={`Moment voor ${routine.title}`}
                      onChange={(e) => onUpdateProfile({ ...lifeProfile, routines: lifeProfile.routines.map((r) => r.id === routine.id ? { ...r, timeOfDay: e.target.value as RoutineItem['timeOfDay'] } : r) })}
                      className="routine-slot rounded-md border border-[var(--border-subtle)] bg-[var(--surface-1)] px-1.5 py-0.5 text-[11px] text-[var(--text-secondary)]">
                      <option value="morning">Ochtend</option>
                      <option value="afternoon">Namiddag</option>
                      <option value="evening">Avond</option>
                    </select>
                    <span className="text-[11px] text-[var(--text-secondary)]">{routine.durationMinutes} min</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                  <button type="button" aria-pressed={routine.remind !== false} title={routine.remind !== false ? 'Seintje staat aan' : 'Seintje staat uit'}
                    onClick={() => onUpdateProfile({ ...lifeProfile, routines: lifeProfile.routines.map((r) => r.id === routine.id ? { ...r, remind: r.remind === false } : r) })}
                    className={`routine-bell p-1 transition ${routine.remind !== false ? 'text-[var(--accent-secondary)]' : 'text-[#6F675E]'}`}>
                    {routine.remind !== false ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveRoutine(routine.id)}
                    className="p-1 text-[#A89E90] hover:text-[var(--status-danger)] transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                  </div>
                </div>
              ))}
              {lifeProfile.routines.length > 0 && (
                <p className="pt-1 text-[11px] text-[var(--text-secondary)]">🔔 Je krijgt een zacht seintje: ochtend op een vrije dag na je stille uren, op een werkdag rond de middag (20 minuutjes). Avond: een uurtje voor je stille uren. Tik op het belletje om het uit te zetten.</p>
              )}
            </div>

            {/* Add Routine Form */}
            <form onSubmit={handleAddRoutine} className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap gap-2 items-center">
              <input
                type="text"
                placeholder={isNl ? 'Nieuwe routine (bijv. Ochtendthee & ademhaling)' : 'New ritual title'}
                value={newRoutineTitle}
                onChange={(e) => setNewRoutineTitle(e.target.value)}
                className="flex-1 min-w-[200px] px-3 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
              />
              <select
                value={newRoutineTime}
                onChange={(e) => setNewRoutineTime(e.target.value as any)}
                className="px-2.5 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
              >
                <option value="morning">{isNl ? 'Ochtend' : 'Morning'}</option>
                <option value="afternoon">{isNl ? 'Middag' : 'Afternoon'}</option>
                <option value="evening">{isNl ? 'Avond' : 'Evening'}</option>
              </select>
              <input
                type="number"
                value={newRoutineDuration}
                onChange={(e) => setNewRoutineDuration(Number(e.target.value))}
                className="w-16 px-2 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] text-center"
              />
              <button
                type="submit"
                disabled={!newRoutineTitle.trim()}
                className="px-4 py-2 rounded-xl bg-[var(--text-primary)] text-[var(--surface-1)] text-xs font-medium disabled:opacity-40"
              >
                {isNl ? 'Toevoegen' : 'Add'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
