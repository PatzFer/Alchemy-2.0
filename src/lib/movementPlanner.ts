import type { EnergyLevel, MovementActivityType, MovementSession } from '../types';

/**
 * Beweging for Patz: move to feel good, not to make up for something.
 * Weekly goal as a soft guide (default 150 min and 2x strength, which helps keep muscle while losing weight).
 */

export interface MoveKind {
  id: MovementActivityType | 'cycling';
  label: string;
  emoji: string;
  type: MovementSession['type'];
  activityType: MovementActivityType;
  isStrength?: boolean;
}

export const MOVE_KINDS: MoveKind[] = [
  { id: 'walking', label: 'Wandelen', emoji: '🚶‍♀️', type: 'walking', activityType: 'walking' },
  { id: 'strength', label: 'Workout thuis', emoji: '💪', type: 'strength', activityType: 'strength', isStrength: true },
  { id: 'pilates', label: 'Pilates', emoji: '🧘‍♀️', type: 'pilates', activityType: 'pilates', isStrength: true },
  { id: 'yoga_stretch', label: 'Yoga / stretchen', emoji: '🌿', type: 'yoga_stretch', activityType: 'yoga_stretch' },
  { id: 'cycling', label: 'Fietsen', emoji: '🚲', type: 'cardio', activityType: 'other' },
  { id: 'swimming', label: 'Zwemmen', emoji: '🏊‍♀️', type: 'cardio', activityType: 'swimming' },
  { id: 'dance', label: 'Dansen', emoji: '💃', type: 'dance', activityType: 'dance' },
  { id: 'other', label: 'Iets anders', emoji: '✦', type: 'cardio', activityType: 'other' },
];

const KIND_LABELS: Record<string, string> = {
  walking: 'Wandelen',
  strength: 'Kracht',
  pilates: 'Pilates',
  yoga: 'Yoga',
  yoga_stretch: 'Yoga / stretchen',
  dance: 'Dansen',
  cardio: 'Cardio',
  swimming: 'Zwemmen',
  paddling: 'Peddelen',
  home_workout: 'Thuisworkout',
  breathwork_restore: 'Ademen / herstel',
  other: 'Iets anders',
};

export function movementLabel(session: Pick<MovementSession, 'title' | 'type' | 'activityType'>): string {
  const kind = KIND_LABELS[session.activityType || session.type] || 'Beweging';
  return session.title && session.title !== kind ? session.title : kind;
}

export interface MovementGoal {
  weeklyMinutes: number;
  weeklyStrength: number;
}

export const DEFAULT_MOVEMENT_GOAL: MovementGoal = { weeklyMinutes: 150, weeklyStrength: 2 };

export const minutesOf = (session: MovementSession) =>
  session.actualDurationMins ?? session.durationMins ?? session.plannedDurationMins ?? 0;

export const isStrengthSession = (session: MovementSession) =>
  session.type === 'strength' || session.type === 'pilates' || session.activityType === 'strength' || session.activityType === 'pilates' || session.activityType === 'home_workout';

function shift(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function weekStart(today: string): string {
  const day = new Date(`${today}T12:00:00`).getDay(); // 0 = sunday
  return shift(today, -((day + 6) % 7));
}

const DAY_LETTERS = ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'];

export interface WeekSummary {
  days: { date: string; letter: string; minutes: number; stepsMinutes: number; steps: number; isToday: boolean; isFuture: boolean; strength: boolean }[];
  minutes: number;
  /** Minuten en stappen die uit je stappen komen (Wandelen (x stappen)). */
  stepsMinutes: number;
  steps: number;
  strengthCount: number;
  sessions: number;
}

export function summarizeWeek(history: MovementSession[] = [], today: string): WeekSummary {
  const start = weekStart(today);
  const done = history.filter((s) => s.completed);
  const days = DAY_LETTERS.map((letter, index) => {
    const date = shift(start, index);
    const onDay = done.filter((s) => s.date === date);
    return {
      date,
      letter,
      minutes: onDay.reduce((sum, s) => sum + minutesOf(s), 0),
      stepsMinutes: onDay.filter((s) => s.stepsCount).reduce((sum, s) => sum + minutesOf(s), 0),
      steps: onDay.reduce((sum, s) => sum + (s.stepsCount || 0), 0),
      isToday: date === today,
      isFuture: date > today,
      strength: onDay.some(isStrengthSession),
    };
  });
  const inWeek = done.filter((s) => s.date >= start && s.date <= shift(start, 6));
  return {
    days,
    minutes: days.reduce((sum, d) => sum + d.minutes, 0),
    stepsMinutes: days.reduce((sum, d) => sum + d.stepsMinutes, 0),
    steps: days.reduce((sum, d) => sum + d.steps, 0),
    strengthCount: inWeek.filter(isStrengthSession).length,
    sessions: inWeek.length,
  };
}

/** A kind line about the week, never a telling-off. */
export function weekLine(summary: WeekSummary, goal: MovementGoal, today: string): string {
  const daysLeft = summary.days.filter((d) => d.date >= today).length;
  const minutesLeft = Math.max(0, goal.weeklyMinutes - summary.minutes);
  const strengthLeft = Math.max(0, goal.weeklyStrength - summary.strengthCount);
  if (minutesLeft === 0 && strengthLeft === 0) return 'Weekdoel gehaald. Wat je nu nog doet, is gewoon voor de fun.';
  if (summary.minutes === 0) return daysLeft >= 5 ? 'Nieuwe week, rustig beginnen. Een wandeling telt ook.' : 'Nog niets deze week. Geen stress: elk kwartiertje telt.';
  const parts: string[] = [];
  if (minutesLeft > 0) parts.push(`nog ${minutesLeft} min`);
  if (strengthLeft > 0) parts.push(`${strengthLeft}× workout`);
  return `Lekker bezig. Te gaan deze week: ${parts.join(' en ')}.`;
}

export interface TodaySuggestion {
  kind: MoveKind;
  minutes: number;
  title: string;
  why: string;
  alternatives: { kind: MoveKind; minutes: number; title: string }[];
  /** She already moved 30+ minutes today. */
  alreadyMoved?: boolean;
}

const kind = (id: MoveKind['id']) => MOVE_KINDS.find((k) => k.id === id) as MoveKind;

export function suggestMovementToday(input: {
  history?: MovementSession[];
  today: string;
  energy?: EnergyLevel;
  goal?: MovementGoal;
  /** True when she noted bleeding, cramps or fatigue in the last day or two. */
  takeItEasy?: boolean;
}): TodaySuggestion {
  const { history = [], today, energy = 'normal', goal = DEFAULT_MOVEMENT_GOAL, takeItEasy = false } = input;
  const summary = summarizeWeek(history, today);
  const yesterday = shift(today, -1);
  const strengthToday = history.some((s) => s.completed && s.date === today && isStrengthSession(s));
  const strengthYesterday = strengthToday || history.some((s) => s.completed && s.date === yesterday && isStrengthSession(s));
  const doneToday = summary.days.find((d) => d.isToday)?.minutes ?? 0;
  const strengthLeft = goal.weeklyStrength - summary.strengthCount;
  const minutesLeft = goal.weeklyMinutes - summary.minutes;
  const gentle = [
    { kind: kind('yoga_stretch'), minutes: 10, title: '10 min stretchen' },
    { kind: kind('walking'), minutes: 15, title: 'Kort blokje om' },
  ];

  if (doneToday >= 30) {
    return { kind: kind('yoga_stretch'), minutes: 10, title: 'Je hebt vandaag al bewogen', why: 'Mooi. Hooguit nog wat stretchen voor het slapen, of gewoon rust.', alternatives: [], alreadyMoved: true };
  }
  if (energy === 'very_low') {
    return { kind: kind('yoga_stretch'), minutes: 10, title: '10 min zacht stretchen', why: 'Weinig energie: rust is ook goed. Wil je toch iets, dan iets heel zachts.', alternatives: [gentle[1]] };
  }
  if (energy === 'low' || takeItEasy) {
    return {
      kind: kind('walking'),
      minutes: 20,
      title: '20 min rustig wandelen',
      why: takeItEasy ? 'Je noteerde dat je lijf wat aandacht vraagt. Buiten lopen doet dan vaak deugd.' : 'Niet je beste dag: een rustige wandeling geeft vaak meer energie dan je denkt.',
      alternatives: gentle,
    };
  }
  if (strengthLeft > 0 && !strengthYesterday) {
    return {
      kind: kind('strength'),
      minutes: 20,
      title: '20 min workout thuis',
      why: 'Kracht helpt je spieren houden terwijl je afvalt. Twintig minuten is genoeg.',
      alternatives: [
        { kind: kind('pilates'), minutes: 25, title: '25 min pilates' },
        { kind: kind('walking'), minutes: 30, title: '30 min wandelen' },
      ],
    };
  }
  if (minutesLeft > 0) {
    return {
      kind: kind('walking'),
      minutes: 30,
      title: '30 min stevig wandelen',
      why: strengthToday
        ? 'Kracht zit er vandaag al in. Als je nog zin hebt: lekker lopen, je spieren herstellen intussen.'
        : strengthYesterday ? 'Gisteren een workout gedaan: vandaag je spieren laten herstellen en lekker lopen.' : 'Een stevige wandeling: goed voor je hoofd, je hart en je energie.',
      alternatives: [
        { kind: kind('cycling'), minutes: 30, title: '30 min fietsen' },
        { kind: kind('dance'), minutes: 15, title: '15 min dansen in de keuken' },
      ],
    };
  }
  return {
    kind: kind('walking'),
    minutes: 20,
    title: 'Vrije keuze',
    why: 'Je weekdoel zit al goed. Doe iets wat je leuk vindt, of neem gewoon rust.',
    alternatives: [gentle[0], { kind: kind('dance'), minutes: 15, title: '15 min dansen' }],
  };
}

export function makeMovementEntry(input: {
  date: string;
  kind: MoveKind;
  minutes: number;
  title?: string;
  feeling?: MovementSession['perceivedExertion'];
  notes?: string;
}): MovementSession {
  return {
    id: `move-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    date: input.date,
    title: input.title?.trim() || input.kind.label,
    type: input.kind.type,
    activityType: input.kind.activityType,
    plannedDurationMins: input.minutes,
    actualDurationMins: input.minutes,
    intensity: input.kind.isStrength ? 'moderate' : 'gentle',
    completed: true,
    perceivedExertion: input.feeling,
    exercises: [],
    notes: input.notes,
  };
}
