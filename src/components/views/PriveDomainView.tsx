import React, { useState } from 'react';
import { useHistoryState } from '../../lib/useHistoryState';
import {
  Heart,
  Activity,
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
  Shield,
  Trash2,
  Smile,
  AlertCircle,
  Droplet,
  Lightbulb,
  Archive,
  Briefcase,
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
  LifeCommitment,
  FoundationFoodProfile,
  FoundationPersonalStyling,
  IntegrationsState,
  Idea,
} from '../../types';
import { CycleView } from './CycleView';
import { getLocalCalendarDateString } from '../../lib/calendarDate';
import { WellbeingView } from './WellbeingView';
import { MealsAndMenuPlanningView } from '../meals/MealsAndMenuPlanningView';
import { localDateKey, type MealsPersonalContext } from '../meals/FoodDayPanel';
import { totalsForDay, latestWeightKg } from '../../lib/nutritionTargets';
import { latestMeasurementOf, shapeNotice } from '../../lib/styleGuide';
import { StylingView } from '../styling/StylingView';
import { calculateCycleStatus, PHASE_DETAILS } from '../../lib/cycleUtils';
import { usesCyclePhases } from '../../lib/cycleInsights';
import { getMoonPhase } from '../../lib/moonPhase';
import { calculateWaterStats } from '../../lib/healthUtils';

export type PriveSubTab =
  | 'overview'
  | 'cycle'
  | 'wellbeing'
  | 'nutrition'
  | 'style'
  | 'goals'
;

interface PriveDomainViewProps {
  /** Private thoughts and notes (from Quick Capture or moved out of Mariluna). */
  ideas?: Idea[];
  onSaveIdea?: (idea: Partial<Idea>) => void;
  onArchiveIdea?: (ideaId: string) => void;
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
  onArchiveIdea,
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
}) => {
  const isNl = lang === 'nl';
  const [activeSubTab, setActiveSubTab] = useHistoryState<string>('prive', initialSubTab);

  React.useEffect(() => {
    if (initialSubTab) {
      setActiveSubTab(initialSubTab);
    }
  }, [initialSubTab]);

  const localNow = new Date();
  const todayStr = `${localNow.getFullYear()}-${String(localNow.getMonth() + 1).padStart(2, '0')}-${String(localNow.getDate()).padStart(2, '0')}`;
  const personalTasks = tasks.filter((t) => t.realm === 'personal');
  const todayPersonalTasks = personalTasks.filter((t) => t.status !== 'completed' && (!t.dueDate || t.dueDate <= todayStr));
  const personalEvents = calendarEvents
    .filter((e) => e.realm === 'personal' && e.date >= todayStr)
    .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));
  const personalGoals = goals.filter((g) => g.realm === 'personal');

  // Cycle status for overview
  const cycleStatus = calculateCycleStatus(cycleProfile, todayStr);
  const mealsPersonal: MealsPersonalContext = {
    age: personalBasics?.age,
    heightMeters: personalBasics?.heightMeters,
    fallbackWeightKg: personalBasics?.weightKg,
    progressLogs: wellbeing.progressLogs,
    movement: wellbeing.movementHistory,
    checkIns: dailyCheckIns,
    symptomLogs: cycleProfile.symptomLogs,
  };
  const todayCheckIn = dailyCheckIns.find((c) => c.date === todayStr);
  const waterStats = calculateWaterStats(wellbeing.waterTracker);

  // Forms for Routines & Commitments
  const [newRoutineTitle, setNewRoutineTitle] = useState('');
  const [newRoutineTime, setNewRoutineTime] = useState<RoutineItem['timeOfDay']>('morning');
  const [newRoutineDuration, setNewRoutineDuration] = useState(30);

  // Form for New Personal Goal
  const [isGoalModalOpen, setIsGoalModalOpen] = useState(false);
  const [newGoalTitle, setNewGoalTitle] = useState('');
  const [newGoalTargetDate, setNewGoalTargetDate] = useState('');

  const subTabs: { id: PriveSubTab; label: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'overview', label: isNl ? 'Overzicht' : 'Overview', icon: User },
    { id: 'cycle', label: isNl ? 'Cyclus' : 'Cycle', icon: Activity },
    { id: 'wellbeing', label: isNl ? 'Gezondheid' : 'Health & Body', icon: Heart },
    { id: 'nutrition', label: isNl ? 'Voeding' : 'Nutrition', icon: Utensils },
    { id: 'style', label: 'Styling', icon: Shirt },
    { id: 'goals', label: isNl ? 'Doelen' : 'Goals', icon: Target },
  ];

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

  const handleCreateGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGoalTitle.trim() || !onSaveGoal) return;
    onSaveGoal({
      id: 'g-' + Date.now(),
      title: newGoalTitle.trim(),
      description: '',
      realm: 'personal',
      targetDate: newGoalTargetDate || undefined,
      status: 'in_progress',
      progress: 0,
      milestones: [],
    });
    setNewGoalTitle('');
    setNewGoalTargetDate('');
    setIsGoalModalOpen(false);
  };

  return (
    <div className="space-y-7 pb-24 text-[var(--text-primary)]">
      {/* Editorial Sanctuary Header */}
      <header className="rounded-3xl border border-[#39776D] bg-gradient-to-br from-[#245047] via-[#172F2B] to-[#111F1D] text-[#F0EBDD] p-6 sm:p-8 shadow-xs relative overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-[#A2A36B] font-medium">
              <span>{isNl ? 'Persoonlijk Domein' : 'Personal Domain'}</span>
              <span>•</span>
              <span>Privé</span>
            </div>
            <h1 className="font-serif text-3xl sm:text-4xl font-normal text-[#F0EBDD] tracking-tight mt-1">
              {isNl ? 'Privé & Leven' : 'Private Life & Sanctuary'}
            </h1>
            <p className="text-xs sm:text-sm text-[#D7DED1] mt-2 max-w-xl font-light leading-relaxed">
              {isNl
                ? 'Je persoonlijke plek voor cyclus, gezondheid, voeding en doelen. Volledig gescheiden van Mariluna.'
                : 'Your personal space for cycle, health, meals and goals. Kept separate from Mariluna.'}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() =>
                onOpenAssistantWithPrompt(
                  isNl
                    ? 'Help me reflecteren op mijn persoonlijke balans, energie en welzijn van deze week.'
                    : 'Help me reflect on my personal rhythm, energy, and wellbeing this week.'
                )
              }
              className="flex items-center gap-2 px-4 py-2 rounded-full border border-[#39776D] bg-[#245047] text-[#F0EBDD] text-xs font-medium hover:border-[var(--accent-secondary)] transition shadow-xs cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent-secondary)]" />
              <span>{isNl ? 'Persoonlijke reflectie' : 'Personal Reflection'}</span>
            </button>
          </div>
        </div>

        {/* Clean Scrollable Secondary Sub-Navigation */}
        <nav
          className="mt-6 pt-4 border-t border-[#39776D] flex items-center gap-1.5 overflow-x-auto no-scrollbar pr-8 [mask-image:linear-gradient(to_right,black_85%,transparent)] sm:[mask-image:none] sm:pr-0"
          aria-label="Prive Subsections"
        >
          {subTabs.map((tab) => {
            const isActive = activeSubTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSubTab(tab.id)}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-medium transition shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-[#A2A36B] text-[#172F2B] shadow-xs'
                    : 'text-[#D7DED1] bg-[#245047]/80 hover:bg-[#39776D] hover:text-[#F0EBDD]'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-[#172F2B]' : 'text-[#B49A7A]'}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </header>

      {/* ============================================================ */}
      {/* 1. OVERVIEW (Personal Command Center)                         */}
      {/* ============================================================ */}
      {activeSubTab === 'overview' && (
        <div className="space-y-6">
          {/* Quick Stats / Highlights */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {/* Cycle Snapshot */}
            <div
              onClick={() => setActiveSubTab('cycle')}
              className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] hover:border-[var(--accent-secondary)] transition cursor-pointer space-y-1 shadow-xs"
            >
              <div className="flex items-center justify-between text-[11px] text-[var(--accent-secondary)] font-medium uppercase tracking-wider">
                <span>{isNl ? 'Cyclusstatus' : 'Cycle Status'}</span>
                <Activity className="w-3.5 h-3.5" />
              </div>
              <div className="font-serif text-lg text-[var(--text-primary)]">
                {cycleProfile.trackingEnabled ? (!usesCyclePhases(cycleProfile) ? 'Geen vaste fases' : PHASE_DETAILS[cycleStatus.activePhase].title) : 'Niet geactiveerd'}
              </div>
              <p className="text-[11px] text-[var(--text-secondary)]">
                {cycleProfile.trackingEnabled
                  ? `${isNl ? 'Dag' : 'Day'} ${cycleStatus.cycleDay} • ${cycleStatus.daysUntilNextPeriod} ${isNl ? 'dagen tot menstruatie' : 'days to period'}`
                  : isNl ? 'Tik om cyclus in te stellen' : 'Tap to set up cycle'}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                <span aria-hidden="true">{getMoonPhase().emoji}</span> {getMoonPhase().name}
              </p>
            </div>

            {/* Daily Energy & Check-in */}
            <div className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] space-y-1 shadow-xs">
              <div className="flex items-center justify-between text-[11px] text-[var(--accent-secondary)] font-medium uppercase tracking-wider">
                <span>{isNl ? 'Dagelijkse Energie' : 'Daily Energy'}</span>
                <Smile className="w-3.5 h-3.5" />
              </div>
              <div className="font-serif text-lg text-[var(--text-primary)]">
                {todayCheckIn?.feeling
                  ? todayCheckIn.feeling === 'good'
                    ? isNl ? 'Goed & energiek' : 'Good & Energetic'
                    : todayCheckIn.feeling === 'lower'
                    ? isNl ? 'Lager dan normaal' : 'Lower energy'
                    : todayCheckIn.feeling === 'sick'
                    ? isNl ? 'Rust & herstel' : 'Sick / Rest'
                    : isNl ? 'Mentaal zwaar' : 'Mentally heavy'
                  : isNl ? 'Nog niet ingevuld' : 'Not recorded yet'}
              </div>
              <p className="text-[11px] text-[var(--text-secondary)]">
                {todayCheckIn?.notes || (isNl ? 'Ingevuld via de Vandaag-pagina' : 'Recorded via Today screen')}
              </p>
            </div>

            {/* Water Tracker Snapshot */}
            <div
              onClick={() => setActiveSubTab('wellbeing')}
              className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] hover:border-[var(--accent-secondary)] transition cursor-pointer space-y-1 shadow-xs"
            >
              <div className="flex items-center justify-between text-[11px] text-[var(--accent-secondary)] font-medium uppercase tracking-wider">
                <span>Water</span>
                <Droplet className="w-3.5 h-3.5 text-[#3B82F6]" />
              </div>
              <div className="font-serif text-lg text-[var(--text-primary)]">
                {String(Number(waterStats.todayVolumeL).toFixed(1)).replace('.', ',')} L
              </div>
              <p className="text-[11px] text-[var(--text-secondary)]">
                {waterStats.todayBottles} / {waterStats.targetBottles} {isNl ? 'flessen van 750 ml' : 'bottles'} ({waterStats.percentOfTarget}%)
              </p>
            </div>

          </div>

          {/* Two Columns: Personal Tasks & Upcoming Calendar */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Personal Tasks */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-[var(--border-subtle)]">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[var(--accent-secondary)]" />
                  <h3 className="font-serif text-base text-[var(--text-primary)] font-medium">
                    {isNl ? 'Persoonlijke taken' : 'Personal Tasks'}
                  </h3>
                </div>
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#A2A36B] text-[#172F2B] font-medium">
                  {todayPersonalTasks.length} {isNl ? 'open' : 'open'}
                </span>
              </div>

              {todayPersonalTasks.length === 0 ? (
                <div className="py-8 text-center text-xs text-[var(--text-muted)] italic">
                  {isNl ? 'Geen openstaande persoonlijke taken.' : 'No open personal tasks today.'}
                </div>
              ) : (
                <div className="space-y-2">
                  {todayPersonalTasks.slice(0, 5).map((task) => (
                    <div
                      key={task.id}
                      className="p-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border-subtle)] flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <button
                          type="button"
                          onClick={() => onToggleTask && onToggleTask(task.id)}
                          className="text-[#B2A796] hover:text-[var(--text-primary)] shrink-0"
                        >
                          <Circle className="w-4 h-4" />
                        </button>
                        <span className="truncate text-[var(--text-primary)]">{task.title}</span>
                      </div>
                      {task.estimatedDurationMinutes && (
                        <span className="text-[10px] text-[var(--text-muted)] shrink-0">
                          {task.estimatedDurationMinutes}m
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Upcoming Personal Calendar Events */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-[var(--border-subtle)]">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[var(--accent-secondary)]" />
                  <h3 className="font-serif text-base text-[var(--text-primary)] font-medium">
                    {isNl ? 'Persoonlijke agenda' : 'Personal Calendar'}
                  </h3>
                </div>
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#A2A36B] text-[#172F2B] font-medium">
                  {personalEvents.length}
                </span>
              </div>

              {personalEvents.length === 0 ? (
                <div className="py-8 text-center text-xs text-[var(--text-muted)] italic">
                  {isNl ? 'Geen persoonlijke afspraken gepland.' : 'No personal events scheduled.'}
                </div>
              ) : (
                <div className="space-y-2">
                  {personalEvents.slice(0, 5).map((event) => (
                    <div
                      key={event.id}
                      className="p-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border-subtle)] flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-medium text-[var(--text-primary)]">{event.title}</div>
                        <div className="text-[10px] text-[var(--text-muted)]">{event.date}</div>
                      </div>
                      <span className="text-[11px] font-mono text-[var(--text-secondary)] bg-[var(--surface-2)] px-2 py-0.5 rounded-md">
                        {event.startTime} - {event.endTime}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Private thoughts & notes: no full brain dump, just a place where nothing gets lost */}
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
                {privateThoughts.length === 0 ? (
                  <p className="text-xs italic text-[var(--text-secondary)] text-center py-3">
                    {isNl ? 'Nog niets. Leg iets vast met Snel vastleggen, of verplaats een idee vanuit Mariluna.' : 'Nothing yet.'}
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {privateThoughts.slice(0, 8).map((idea) => (
                      <li key={idea.id} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-2)] p-3 space-y-2">
                        <div>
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
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })()}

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

          {/* Nutrition shortcut */}
          <div className="grid grid-cols-1 gap-4">
            <div
              onClick={() => setActiveSubTab('nutrition')}
              className="p-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-2)] hover:border-[var(--accent-secondary)] transition cursor-pointer space-y-1 shadow-xs"
            >
              <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
                <Utensils className="w-4 h-4 text-[var(--accent-secondary)]" />
                <span>{isNl ? 'Voeding' : 'Nutrition'}</span>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                {(() => {
                  const eaten = totalsForDay(nutrition.foodLog, localDateKey());
                  return eaten.kcal > 0
                    ? `Vandaag gegeten: ±${Math.round(eaten.kcal)} kcal · ${Math.round(eaten.protein)} g eiwit`
                    : 'Nog niets genoteerd vandaag. Weekmenu, recepten en boodschappen staan hier ook.';
                })()}
              </p>
              <div className="text-[11px] text-[var(--accent-secondary)] pt-1 flex items-center gap-1 font-medium">
                <span>{isNl ? 'Naar voeding' : 'View nutrition'}</span>
                <ArrowRight className="w-3 h-3" />
              </div>
            </div>

          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* 2. CYCLUS (Embeds full CycleView seamlessly)                  */}
      {/* ============================================================ */}
      {activeSubTab === 'cycle' && (
        <CycleView
          cycleProfile={cycleProfile}
          onUpdateCycleProfile={onUpdateCycleProfile}
          dailyCheckIns={dailyCheckIns}
          onSaveDailyCheckIn={onSaveDailyCheckIn}
          tasks={tasks}
          calendarEvents={calendarEvents}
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
        />
      )}

      {/* ============================================================ */}
      {/* 6. DOELEN (Personal Goals)                                    */}
      {/* ============================================================ */}
      {activeSubTab === 'goals' && (
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-serif text-xl font-normal text-[var(--text-primary)]">
                {isNl ? 'Persoonlijke doelen' : 'Personal Aspirations'}
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                {isNl ? 'Rustige, betekenisvolle intenties voor je eigen leven.' : 'Calm, intentional aspirations for your private life.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsGoalModalOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--text-primary)] text-[var(--surface-1)] text-xs font-medium hover:bg-[#433D37] transition shadow-xs cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isNl ? 'Nieuw doel' : 'New Goal'}</span>
            </button>
          </div>

          {personalGoals.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] p-10 text-center space-y-2">
              <p className="text-xs text-[var(--text-secondary)] italic">
                {isNl ? 'Nog geen persoonlijke doelen.' : 'No personal goals recorded yet.'}
              </p>
              <button
                type="button"
                onClick={() => setIsGoalModalOpen(true)}
                className="text-xs text-[var(--accent-secondary)] font-medium hover:underline cursor-pointer"
              >
                {isNl ? '+ Voeg je eerste persoonlijke doel toe' : '+ Add your first personal goal'}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {personalGoals.map((goal) => (
                <div
                  key={goal.id}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4 space-y-3 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="font-serif text-base text-[var(--text-primary)] font-medium">{goal.title}</h4>
                    {goal.targetDate && (
                      <span className="text-[10px] text-[var(--accent-secondary)] bg-[var(--surface-2)] px-2 py-0.5 rounded-md shrink-0">
                        {goal.targetDate}
                      </span>
                    )}
                  </div>
                  {goal.description && (
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{goal.description}</p>
                  )}
                  {goal.milestones && goal.milestones.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-[var(--border-subtle)]">
                      {goal.milestones.map((m) => (
                        <div key={m.id} className="flex items-center gap-2 text-xs text-[var(--text-primary)]">
                          <button
                            type="button"
                            onClick={() => onToggleMilestone && onToggleMilestone(goal.id, m.id)}
                            className="text-[var(--accent-secondary)] hover:text-[var(--text-primary)]"
                          >
                            {m.completed ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-[var(--status-success)]" />
                            ) : (
                              <Circle className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <span className={m.completed ? 'line-through text-[#9E9588]' : ''}>
                            {m.title}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Goal Modal */}
          {isGoalModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
              <div className="bg-[var(--surface-1)] border border-[var(--border-subtle)] rounded-3xl max-w-sm w-full p-6 space-y-4 shadow-xl text-[var(--text-primary)]">
                <h3 className="font-serif text-lg text-[var(--text-primary)]">
                  {isNl ? 'Nieuw Persoonlijk Doel' : 'New Personal Goal'}
                </h3>
                <form onSubmit={handleCreateGoal} className="space-y-3">
                  <input
                    type="text"
                    placeholder={isNl ? 'Titel doel (bijv. Dagelijks ochtendritueel behouden)' : 'Goal title'}
                    value={newGoalTitle}
                    onChange={(e) => setNewGoalTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
                    autoFocus
                  />
                  <input
                    type="date"
                    value={newGoalTargetDate}
                    onChange={(e) => setNewGoalTargetDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
                  />
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setIsGoalModalOpen(false)}
                      className="px-3 py-1.5 rounded-xl text-xs text-[var(--text-secondary)]"
                    >
                      {isNl ? 'Annuleren' : 'Cancel'}
                    </button>
                    <button
                      type="submit"
                      disabled={!newGoalTitle.trim()}
                      className="px-4 py-1.5 rounded-xl bg-[var(--text-primary)] text-[var(--surface-1)] text-xs font-medium disabled:opacity-40"
                    >
                      {isNl ? 'Opslaan' : 'Save'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ============================================================ */}
      {/* 7. ROUTINES & LEVENSSTRUCTUUR                                */}
      {/* ============================================================ */}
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
                  <div className="flex items-center gap-2.5">
                    <Clock className="w-3.5 h-3.5 text-[var(--accent-secondary)]" />
                    <span className="font-medium text-[var(--text-primary)]">{routine.title}</span>
                    <span className="text-[10px] text-[var(--text-secondary)] bg-[var(--surface-2)] px-2 py-0.5 rounded-md capitalize">
                      {routine.timeOfDay} • {routine.durationMinutes}m
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveRoutine(routine.id)}
                    className="p-1 text-[#A89E90] hover:text-[var(--status-danger)] transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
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
