import React from 'react';
import { CalendarDays, CheckCircle2, Circle, Clock, ArrowRight, Sparkles, Target, Droplet, Utensils, Footprints, Plus, Compass } from 'lucide-react';
import { Task, CalendarEvent, ActiveWorldFilter, Idea, DailyCheckIn } from '../../types';
import { CheckInCard } from '../CheckInModal';
import { todayFocus, type BodyToday } from '../../lib/todayDashboard';
import type { WeekRange, WeekReview } from '../../lib/weekReview';
import { getMoonPhase } from '../../lib/moonPhase';
import { getIsoWeekKey, getWeekFocusIdeas, getWeekNumber } from '../../lib/weekFocus';
import { groupTasksForToday } from '../../lib/todayDashboardModel';
import { calculateBusyMinutes } from '../../lib/scheduleCapacity';
import { evaluateDayGuard, isWorkDay, type WorkSchedule } from '../../lib/dayGuard';

interface TodayDashboardViewProps {
  tasks: Task[];
  events: CalendarEvent[];
  activeWorld: ActiveWorldFilter;
  onToggleTask: (id: string) => void;
  onOpenTasks: () => void;
  onOpenCalendar: () => void;
  onOpenJarvis: () => void;
  ideas?: Idea[];
  onOpenMariluna?: () => void;
  /** Ritme in Privé (maan + hoe je je voelde). */
  onOpenRhythm?: () => void;
  /** "Wat nu?": Jarvis names one next step within one world. */
  onAskWatNu?: (world: 'personal' | 'mariluna') => void;
  /** De ene check-in van vandaag (Privé). */
  todayCheckIn?: DailyCheckIn;
  onOpenCheckIn?: () => void;
  /** Zondag (of maandag/dinsdag als gemist): uitnodiging voor de terugblik. */
  reviewInvite?: WeekRange | null;
  onOpenReview?: () => void;
  /** De 3 keuzes van de laatste terugblik. */
  weekChoices?: WeekReview | null;
  onToggleChoice?: (index: number) => void;
  /** Privé-cijfers van vandaag; leeg in de Mariluna-wereld. */
  body?: BodyToday;
  onAddWater?: () => void;
  onOpenFood?: () => void;
  onOpenMovement?: () => void;
  onOpenWater?: () => void;
  /** Move a task to tomorrow: nothing is ever "late", it simply moves. */
  onPostponeTasks?: (ids: string[]) => void;
  /** Eén taak naar de eerstvolgende goede dag (de planner kiest). */
  onMoveTask?: (id: string) => void;
  /** Kaart 'Plan mijn week'. */
  weekPlan?: React.ReactNode;
  /** Dagritueel-kaart (alleen Privé). */
  ritual?: React.ReactNode;
  /** Vaste werkdagen, voor de bewaker. */
  workSchedule?: WorkSchedule;
  lang?: 'nl' | 'en';
}

const GUARD_DISMISS_KEY = 'alchemy_guard_dismissed_v1';
const readDismissed = () => { try { return localStorage.getItem(GUARD_DISMISS_KEY) || ''; } catch { return ''; } };

const localDate = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
};

export const TodayDashboardView: React.FC<TodayDashboardViewProps> = ({
  tasks, events, activeWorld, onToggleTask, onOpenTasks, onOpenCalendar, onOpenJarvis, ideas = [], onOpenMariluna, onOpenRhythm, onAskWatNu, todayCheckIn, onOpenCheckIn, reviewInvite, onOpenReview, weekChoices, onToggleChoice, body, onAddWater, onOpenFood, onOpenMovement, onOpenWater, onPostponeTasks, onMoveTask, weekPlan, ritual, workSchedule, lang = 'nl'
}) => {
  const [guardDismissed, setGuardDismissed] = React.useState(readDismissed);
  const moon = getMoonPhase();
  const weekKey = getIsoWeekKey();
  const weekFocus = activeWorld === 'personal' ? [] : getWeekFocusIdeas(ideas, weekKey);
  const nl = lang === 'nl';
  const today = localDate();
  const visible = (realm?: string) => activeWorld === 'all' || realm === activeWorld;
  const taskGroups = groupTasksForToday(tasks, today, activeWorld);
  const todayTasks = [...taskGroups.overdue, ...taskGroups.dueToday];
  const overdueCount = taskGroups.overdue.length;
  const todayEvents = events.filter(e => e.date === today && visible(e.realm)).sort((a,b) => a.startTime.localeCompare(b.startTime));
  const estimatedTaskMinutes = taskGroups.dueToday.reduce((total, task) => total + (task.estimatedDuration || 30), 0);
  const scheduledMinutes = calculateBusyMinutes(todayEvents);
  const now = new Date();
  const privateAllowed = activeWorld !== 'mariluna';
  const focus = todayFocus({
    hour: now.getHours(),
    weekday: now.getDay(),
    privateAllowed,
    checkIn: privateAllowed ? todayCheckIn : undefined,
    tasksToday: todayTasks,
    overdueCount,
    taskMinutes: estimatedTaskMinutes,
    busyMinutes: scheduledMinutes,
    body: privateAllowed ? body : undefined,
  });
  const workDay = workSchedule ? isWorkDay(workSchedule, today) : false;
  const guard = workSchedule ? evaluateDayGuard({
    date: today,
    nowMinutes: now.getHours() * 60 + now.getMinutes(),
    schedule: workSchedule,
    tasks: todayTasks,
    events: events.filter(e => e.date === today),
    checkIn: privateAllowed ? todayCheckIn : undefined,
    allTasks: tasks.filter(t => visible(t.realm)),
  }) : null;
  const guardKey = guard ? `${today}:${guard.mode}` : '';
  const showGuard = guard && guard.mode !== 'none' && guardDismissed !== guardKey;
  const dismissGuard = () => { try { localStorage.setItem(GUARD_DISMISS_KEY, guardKey); } catch { /* ok */ } setGuardDismissed(guardKey); };
  const litres = (bottles: number) => (bottles * 0.75).toLocaleString('nl-BE', { maximumFractionDigits: 2 });
  const formatDuration = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const remainder = minutes % 60;
    if (hours && remainder) return `${hours}u ${remainder}m`;
    if (hours) return `${hours}u`;
    return `${minutes}m`;
  };
  const priorityLabel = (priority: Task['priority']) => nl
    ? priority === 'high' ? 'Hoog' : priority === 'medium' ? 'Gemiddeld' : 'Laag'
    : priority;
  const dateLabel = new Intl.DateTimeFormat(nl ? 'nl-BE' : 'en-GB', { weekday:'long', day:'numeric', month:'long' }).format(new Date());

  return <div className="mx-auto max-w-5xl space-y-6 pb-10">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--accent-secondary)]">{dateLabel}{workSchedule && <span id="today-workday" className="ml-2 normal-case tracking-normal font-medium text-[var(--text-secondary)]">· {workDay ? `werkdag ${workSchedule.start}–${workSchedule.end}` : 'vrije dag'}</span>}</p>
        <h1 className="mt-2 font-serif text-4xl sm:text-5xl">{nl ? 'Hoi Patz. Dit is je dag.' : 'Your day, in balance.'}</h1>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">{nl ? `Wat er vandaag speelt${activeWorld === 'mariluna' ? ' in Mariluna' : activeWorld === 'personal' ? ' in Privé' : ''}. Niet alles hoeft.` : 'A clear view of what needs your attention today.'}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {onAskWatNu && (activeWorld === 'all'
          ? <>
              <button id="today-wat-nu-prive" onClick={() => onAskWatNu('personal')} className="inline-flex items-center gap-2 rounded-full bg-emerald-700/80 px-4 py-2 text-sm text-white hover:bg-emerald-700"><Sparkles size={16}/>Wat nu? · Privé</button>
              <button id="today-wat-nu-mariluna" onClick={() => onAskWatNu('mariluna')} className="inline-flex items-center gap-2 rounded-full bg-purple-700/80 px-4 py-2 text-sm text-white hover:bg-purple-700"><Sparkles size={16}/>Wat nu? · Mariluna</button>
            </>
          : <button id="today-wat-nu" onClick={() => onAskWatNu(activeWorld)} className="inline-flex items-center gap-2 rounded-full bg-[var(--accent-primary)] px-4 py-2 text-sm text-white hover:opacity-90"><Sparkles size={16}/>Wat nu?</button>)}
        <button onClick={onOpenJarvis} className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] px-4 py-2 text-sm hover:bg-[var(--surface-2)]">
          {nl ? 'Even kletsen met Jarvis' : 'Talk with Jarvis'}
        </button>
      </div>
    </header>

    <section id="today-focus" className="rounded-3xl border border-[var(--accent-secondary)]/50 bg-[var(--surface-1)] p-5 space-y-2">
      <div className="flex items-center gap-2 text-sm font-semibold text-[var(--accent-secondary)]"><Compass size={17}/>Waar het vandaag om draait</div>
      <p className="font-serif text-xl leading-snug text-[var(--text-primary)]">{focus.line}</p>
    </section>



    {showGuard && guard && <section id="today-guard" data-guard={guard.mode} className={`rounded-3xl border p-5 space-y-3 bg-[var(--surface-1)] ${guard.mode === 'brake' ? 'border-amber-400/60' : 'border-[var(--accent-primary)]'}`}>
      <div className="text-sm font-semibold text-[var(--accent-secondary)]">{guard.mode === 'brake' ? '✋ ' : '👉 '}{guard.title}</div>
      <p className="text-sm leading-relaxed text-[var(--text-primary)]">{guard.body}</p>
      <div className="flex flex-wrap gap-2">
        {guard.mode === 'brake' && guard.postponeIds.length > 0 && onPostponeTasks && <button type="button" id="today-guard-postpone" onClick={() => { onPostponeTasks(guard.postponeIds); dismissGuard(); }}
          className="rounded-full bg-[var(--accent-primary)] px-4 py-2 text-sm text-white hover:opacity-90">{guard.postponeIds.length === 1 ? 'Eentje naar morgen' : `${guard.postponeIds.length} naar morgen`}</button>}
        {guard.mode === 'push' && guard.starterId && <button type="button" id="today-guard-done" onClick={() => { onToggleTask(guard.starterId!); dismissGuard(); }}
          className="rounded-full bg-[var(--accent-primary)] px-4 py-2 text-sm text-white hover:opacity-90">Gedaan!</button>}
        {guard.mode === 'push' && !guard.starterId && <button type="button" id="today-guard-tasks" onClick={onOpenTasks}
          className="rounded-full bg-[var(--accent-primary)] px-4 py-2 text-sm text-white hover:opacity-90">Kies iets</button>}
        <button type="button" id="today-guard-dismiss" onClick={dismissGuard}
          className="rounded-full border border-[var(--border-strong)] px-4 py-2 text-sm text-[var(--text-primary)] hover:bg-[var(--surface-2)]">{guard.mode === 'brake' ? 'Ik weet het, het lukt' : 'Vandaag echt niet'}</button>
      </div>
    </section>}

    {privateAllowed && reviewInvite && onOpenReview && <button type="button" id="today-review-invite" onClick={onOpenReview}
      className="w-full rounded-3xl border border-[var(--accent-primary)] bg-[var(--surface-1)] p-5 text-left hover:bg-[var(--surface-2)]">
      <div className="flex items-center gap-2 text-sm font-semibold text-[var(--accent-secondary)]"><Sparkles size={17}/>Terugblik op je week</div>
      <p className="mt-1 text-sm text-[var(--text-primary)]">Hoe was je week, en wat neem je mee? Twee minuutjes, met Jarvis.</p>
    </button>}

    {privateAllowed && weekChoices && <section id="today-week-choices" className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5">
      <div className="text-sm font-semibold text-[var(--accent-secondary)]">Jouw {weekChoices.chosen.length === 1 ? 'keuze' : weekChoices.chosen.length} voor deze week</div>
      <ul className="mt-2 space-y-1">
        {weekChoices.chosen.map((c, i) => <li key={c.text}>
          <button type="button" onClick={() => onToggleChoice?.(i)} aria-pressed={c.done} className="flex w-full items-center gap-2 rounded-xl px-1 py-1.5 text-left text-sm hover:bg-[var(--surface-2)]">
            {c.done ? <CheckCircle2 size={17} className="shrink-0 text-emerald-300"/> : <Circle size={17} className="shrink-0 text-[var(--text-muted)]"/>}
            <span className={c.done ? 'text-[var(--text-muted)] line-through' : ''}>{c.text}</span>
          </button>
        </li>)}
      </ul>
    </section>}

    {activeWorld !== 'mariluna' && onOpenCheckIn && <CheckInCard id="today-energy" checkIn={todayCheckIn} onOpen={onOpenCheckIn} showTip={false} />}
    {privateAllowed && ritual}

    {privateAllowed && body && <section id="today-body" className="grid grid-cols-3 gap-2">
      <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-3.5 space-y-1">
        <button type="button" onClick={onOpenWater} className="flex w-full items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-secondary)]">Water <Droplet size={14}/></button>
        <p className="text-xl font-semibold tabular-nums text-[var(--text-primary)]">{body.waterBottles}<span className="text-sm text-[var(--text-muted)]"> / {body.waterTarget}</span></p>
        <p className="text-[10px] text-[var(--text-muted)]">flessen · {litres(body.waterBottles)} L</p>
        {onAddWater && <button type="button" id="today-add-water" onClick={onAddWater} aria-label="Fles water erbij" className="mt-1 inline-flex w-full items-center justify-center gap-1 rounded-xl bg-[var(--surface-2)] py-1.5 text-[11px] text-[var(--text-primary)] hover:bg-[var(--accent-primary)]"><Plus size={12}/> Fles</button>}
      </div>
      <button type="button" onClick={onOpenFood} className="flex flex-col justify-start rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-3.5 space-y-1 text-left hover:border-[var(--accent-secondary)]">
        <span className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-secondary)]">Eten <Utensils size={14}/></span>
        {body.kcal > 0
          ? <><p className="text-xl font-semibold tabular-nums text-[var(--text-primary)]">±{body.kcal}<span className="text-sm text-[var(--text-muted)]"> kcal</span></p>
              <p className="text-[10px] text-[var(--text-muted)]">{body.protein} g eiwit{body.proteinTarget ? ` · doel ${body.proteinTarget.low}+` : ''}</p></>
          : <><p className="text-xl font-semibold tabular-nums text-[var(--text-primary)]">–</p><p className="text-[10px] text-[var(--text-muted)]">Nog niets genoteerd</p></>}
      </button>
      <button type="button" onClick={onOpenMovement} className="flex flex-col justify-start rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-3.5 space-y-1 text-left hover:border-[var(--accent-secondary)]">
        <span className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-secondary)]">Bewegen <Footprints size={14}/></span>
        <p className="text-xl font-semibold tabular-nums text-[var(--text-primary)]">{body.sessionsThisWeek}<span className="text-sm text-[var(--text-muted)]"> / {body.weeklyTarget}</span></p>
        <p className="text-[10px] text-[var(--text-muted)]">{body.steps !== undefined ? `keer deze week · ${body.steps.toLocaleString('nl-BE')} stappen` : body.movedMinsToday ? `keer deze week · vandaag ${body.movedMinsToday} min` : 'keer deze week'}</p>
      </button>
    </section>}


    {activeWorld !== 'personal' && onOpenMariluna && <section id="today-week-focus" className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--accent-secondary)]"><Target size={17}/>Weekkeuze Mariluna · week {getWeekNumber(weekKey)}</div>
        <button onClick={onOpenMariluna} className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]">{weekFocus.length ? 'Aanpassen' : 'Kiezen'} <ArrowRight size={13}/></button>
      </div>
      {weekFocus.length
        ? <ul className="mt-3 flex flex-wrap gap-2">{weekFocus.map(i => <li key={i.id} className="rounded-full bg-[var(--surface-2)] px-3 py-1 text-sm">{i.title}</li>)}</ul>
        : <p className="mt-2 text-sm text-[var(--text-muted)]">Nog niks gekozen. Pak 1 tot 3 ideeën voor deze week, meer hoeft echt niet.</p>}
    </section>}

    {weekPlan}

    <div className="grid gap-4 sm:grid-cols-2">
      <section className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--accent-secondary)]"><CheckCircle2 size={17}/>{nl ? 'Vandaag' : 'Today’s focus'}</div>
          <span className="rounded-full bg-[var(--surface-2)] px-3 py-1 text-xs">{todayTasks.length}</span>
        </div>
        <div className="mt-4 space-y-4">
          {overdueCount > 0 && <div id="today-earlier">
            <div className="mb-1 flex items-center justify-between gap-2 px-2">
              <h3 className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)]">{nl ? 'Van eerder · mag naar later' : 'From earlier · can wait'}</h3>
              {onPostponeTasks && <button type="button" onClick={() => onPostponeTasks(taskGroups.overdue.map(t => t.id))} className="text-[11px] text-[var(--text-secondary)] underline-offset-2 hover:underline">{nl ? 'Alles naar morgen' : 'All to tomorrow'}</button>}
            </div>
            <div className="space-y-1">
              {taskGroups.overdue.slice(0, 6).map(task => <div key={task.id} className="flex items-start gap-1 rounded-xl px-2 py-2 text-sm transition hover:bg-[var(--surface-2)]">
                <button onClick={() => onToggleTask(task.id)} aria-label={nl ? `Voltooi taak: ${task.title}` : `Complete task: ${task.title}`} className="flex min-w-0 flex-1 items-start gap-3 text-left">
                  <Circle size={17} className="mt-0.5 shrink-0 text-[var(--text-muted)]"/>
                  <span className="min-w-0 flex-1">
                    <span className="block">{task.title}</span>
                    <span className="mt-1 block text-[11px] text-[var(--text-muted)]">{priorityLabel(task.priority)}</span>
                  </span>
                </button>
                {onPostponeTasks && <button type="button" onClick={() => onPostponeTasks([task.id])} aria-label={`Naar morgen: ${task.title}`} className="shrink-0 rounded-full px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--surface-1)]">{nl ? 'Morgen' : 'Tomorrow'}</button>}
              </div>)}
            </div>
          </div>}
          {taskGroups.dueToday.length > 0 && <div>
            <h3 className="mb-1 px-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)]">{nl ? 'Voor vandaag' : 'Due today'} · {taskGroups.dueToday.length}</h3>
            <div className="space-y-1">
              {taskGroups.dueToday.slice(0, Math.max(0, 6 - Math.min(overdueCount, 6))).map(task => <div key={task.id} className="flex items-start gap-1 rounded-xl px-2 py-2 text-sm transition hover:bg-[var(--surface-2)]">
                <button onClick={() => onToggleTask(task.id)} aria-label={nl ? `Voltooi taak: ${task.title}` : `Complete task: ${task.title}`} className="flex min-w-0 flex-1 items-start gap-3 text-left">
                  <Circle size={17} className="mt-0.5 shrink-0 text-[var(--text-muted)]"/>
                  <span className="min-w-0 flex-1">
                    <span className="block">{task.plannedTime && <span className="mr-1.5 font-mono text-xs text-[var(--accent-secondary)]">{task.plannedTime}</span>}{task.title}</span>
                    <span className="mt-1 block text-[11px] text-[var(--text-muted)]">{priorityLabel(task.priority)}{task.realm === 'mariluna' ? ' · Mariluna' : ''}</span>
                  </span>
                </button>
                {onMoveTask && <button type="button" onClick={() => onMoveTask(task.id)} aria-label={`Schuif op: ${task.title}`} className="today-move shrink-0 rounded-full px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--surface-1)]">Schuif op</button>}
              </div>)}
            </div>
          </div>}
          {todayTasks.length === 0 && <p className="py-3 text-sm text-[var(--text-muted)]">{nl ? 'Niks dringends. Lekker.' : 'No urgent tasks. Room to breathe.'}</p>}
          {todayTasks.length > 6 && <p className="px-2 text-[11px] text-[var(--text-muted)]">{nl ? `En nog ${todayTasks.length - 6} taken in je takenlijst.` : `And ${todayTasks.length - 6} more in your task list.`}</p>}
          {taskGroups.dueToday.length > 0 && <p className="px-2 pt-2 text-[11px] text-[var(--text-muted)]">{nl ? `Geschatte taakduur: ${formatDuration(estimatedTaskMinutes)}` : `Estimated task time: ${formatDuration(estimatedTaskMinutes)}`}</p>}
        </div>
        <button onClick={onOpenTasks} className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-[var(--accent-secondary)]">{nl ? 'Alle taken' : 'All tasks'} <ArrowRight size={14}/></button>
      </section>

      <section className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--accent-secondary)]"><CalendarDays size={17}/>{nl ? 'Agenda vandaag' : 'Today’s agenda'}</div>
          <span className="rounded-full bg-[var(--surface-2)] px-3 py-1 text-xs">{todayEvents.length}</span>
        </div>
        <div className="mt-4 space-y-3">
          {todayEvents.length ? todayEvents.slice(0,6).map(event => <div key={event.id} className="flex items-start gap-3 text-sm">
            <span className="flex items-center gap-1 text-xs tabular-nums text-[var(--text-muted)]"><Clock size={13}/>{event.startTime}</span>
            <span>{event.title}</span>
          </div>) : <p className="py-3 text-sm text-[var(--text-muted)]">{nl ? 'Niks in je agenda vandaag.' : 'Nothing scheduled yet today.'}</p>}
          {scheduledMinutes > 0 && <p className="pt-2 text-[11px] text-[var(--text-muted)]">{nl ? `Ingeplande tijd: ${formatDuration(scheduledMinutes)}` : `Scheduled time: ${formatDuration(scheduledMinutes)}`}</p>}
        </div>
        <button onClick={onOpenCalendar} className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-[var(--accent-secondary)]">{nl ? 'Open agenda' : 'Open calendar'} <ArrowRight size={14}/></button>
      </section>
    </div>

    <section id="today-rhythm" className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-2">
      <div className="flex items-center gap-2 text-sm font-semibold text-[var(--accent-secondary)]"><span aria-hidden="true">{moon.emoji}</span>Ritme vandaag</div>
      <p className="text-sm"><strong className="font-medium">{moon.name}</strong> <span className="text-[var(--text-secondary)]">· {moon.theme}</span></p>
      {activeWorld !== 'mariluna' && onOpenRhythm && <button onClick={onOpenRhythm} className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)] underline-offset-2 hover:underline">Jouw ritme van de laatste weken <ArrowRight size={12}/></button>}
    </section>
  </div>;
};
