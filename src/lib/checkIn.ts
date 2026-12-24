/**
 * Eén check-in per dag: slaap, energie, stemming en een korte notitie.
 * Hier staan de labels en de kleine berekeningen voor Vandaag, Privé en Ritme.
 */
import type { DailyCheckIn, EnergyLevel, MoodState } from '../types';
import { calculateSleepDurationMinutes, formatSleepDuration } from './healthUtils';
import { ENERGY_OPTIONS, isLowEnergy } from './energyCheckIn';

export const MOOD_OPTIONS: { id: MoodState; label: string }[] = [
  { id: 'calm', label: 'Rustig' },
  { id: 'focused', label: 'Gefocust' },
  { id: 'reflective', label: 'Bezinnend' },
  { id: 'sensitive', label: 'Gevoelig' },
  { id: 'expansive', label: 'Bruisend' },
  { id: 'overstimulated', label: 'Overprikkeld' },
];

export const ENERGY_VALUE: Record<EnergyLevel, number> = { very_low: 1, low: 2, normal: 3, good: 4, high: 5 };

export function localDateKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function moodLabel(mood?: MoodState): string | undefined {
  return MOOD_OPTIONS.find((m) => m.id === mood)?.label;
}

export function sleepMinutesOf(c?: DailyCheckIn): number | null {
  if (!c) return null;
  const mins = calculateSleepDurationMinutes(c.sleepTime, c.wakeTime);
  return mins && mins > 0 && mins < 16 * 60 ? mins : null;
}

/** "8u30 slaap · energie goed · rustig" */
export function checkInSummary(c?: DailyCheckIn): string | null {
  if (!c) return null;
  const parts: string[] = [];
  const sleep = sleepMinutesOf(c);
  if (sleep) parts.push(`${formatSleepDuration(sleep)} slaap`);
  const energy = ENERGY_OPTIONS.find((o) => o.id === c.energy);
  if (energy) parts.push(`energie ${energy.label.toLowerCase()}`);
  const mood = moodLabel(c.mood);
  if (mood) parts.push(mood.toLowerCase());
  return parts.length ? parts.join(' · ') : null;
}

/** Eén korte, eerlijke zin op basis van vandaag. */
export function checkInTip(c?: DailyCheckIn): string | null {
  if (!c) return null;
  const sleep = sleepMinutesOf(c);
  if (isLowEnergy(c.energy) && sleep !== null && sleep < 6.5 * 60) return 'Korte nacht en weinig fut. Vandaag alleen wat echt moet, en vroeg je bed in.';
  if (isLowEnergy(c.energy)) return 'Rustig aan vandaag. Alleen wat echt moet, de rest kan morgen ook.';
  if (c.mood === 'overstimulated') return 'Veel prikkels. Plan een kwartiertje niks, zonder scherm.';
  if (sleep !== null && sleep < 6.5 * 60) return 'Je sliep kort. Gaat het goed? Top, maar geen late avond vandaag.';
  if (c.energy === 'good' || c.energy === 'high') return 'Goeie energie. Pak het ene ding dat ertoe doet en begin ermee.';
  return null;
}

export interface RhythmDay {
  date: string;
  energy?: number; // 1..5
  sleepMins?: number;
  mood?: MoodState;
}

export interface RhythmOverview {
  days: RhythmDay[]; // oud → nieuw, ook dagen zonder check-in
  checkedIn: number;
  avgSleepMins: number | null;
  avgEnergy: number | null;
  topMood?: MoodState;
  insights: string[];
}

function addDays(date: string, delta: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return localDateKey(new Date(y, m - 1, d + delta));
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** Patroon van de laatste dagen, zonder te veel te beweren bij weinig gegevens. */
/**
 * Eén check-in per dag. Bestaan er twee voor dezelfde dag (bv. van je gsm en je computer),
 * dan worden ze samengevoegd: per veld telt de nieuwste ingevulde waarde.
 */
export function mergeCheckInsByDate(checkIns: DailyCheckIn[] = []): DailyCheckIn[] {
  const byDate = new Map<string, DailyCheckIn>();
  const sorted = [...checkIns].filter(Boolean).sort((a, b) => (a.timestamp || '').localeCompare(b.timestamp || ''));
  for (const c of sorted) {
    const prev = byDate.get(c.date);
    if (!prev) { byDate.set(c.date, { ...c }); continue; }
    const defined = Object.fromEntries(Object.entries(c).filter(([, v]) => v !== undefined && v !== ''));
    byDate.set(c.date, { ...prev, ...defined, id: prev.id });
  }
  return [...byDate.values()].sort((a, b) => b.date.localeCompare(a.date));
}

export function checkInOn(checkIns: DailyCheckIn[] = [], date: string): DailyCheckIn | undefined {
  return mergeCheckInsByDate(checkIns.filter((c) => c?.date === date))[0];
}

export function rhythmOverview(checkIns: DailyCheckIn[], today: string, span = 14): RhythmOverview {
  const byDate = new Map(mergeCheckInsByDate(checkIns).map((c) => [c.date, c]));
  const days: RhythmDay[] = [];
  for (let i = span - 1; i >= 0; i -= 1) {
    const date = addDays(today, -i);
    const c = byDate.get(date);
    days.push({
      date,
      energy: c?.energy ? ENERGY_VALUE[c.energy] : undefined,
      sleepMins: sleepMinutesOf(c) ?? undefined,
      mood: c?.mood,
    });
  }
  const filled = days.filter((d) => d.energy !== undefined || d.sleepMins !== undefined);
  const sleeps = days.flatMap((d) => (d.sleepMins ? [d.sleepMins] : []));
  const energies = days.flatMap((d) => (d.energy ? [d.energy] : []));
  const moodCount = new Map<MoodState, number>();
  days.forEach((d) => d.mood && moodCount.set(d.mood, (moodCount.get(d.mood) ?? 0) + 1));
  const topMood = [...moodCount.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];

  const insights: string[] = [];
  const pairs = days.flatMap((d) => (d.energy && d.sleepMins ? [{ energy: d.energy, sleep: d.sleepMins }] : []));
  const shortNights = pairs.filter((d) => d.sleep < 7 * 60);
  const longNights = pairs.filter((d) => d.sleep >= 7 * 60);
  const short = avg(shortNights.map((d) => d.energy));
  const long = avg(longNights.map((d) => d.energy));
  const shortN = shortNights.length;
  const longN = longNights.length;
  if (shortN >= 2 && longN >= 2 && short !== null && long !== null && long - short >= 0.8) {
    insights.push('Na een nacht korter dan 7 uur is je energie duidelijk lager. Slaap is jouw grootste knop.');
  }
  const avgSleep = avg(sleeps);
  if (sleeps.length >= 4 && avgSleep !== null && avgSleep < 7 * 60) {
    insights.push(`Je slaapt gemiddeld ${formatSleepDuration(Math.round(avgSleep))}. Een halfuur vroeger naar bed zou al schelen.`);
  }
  const lowDays = energies.filter((e) => e <= 2).length;
  if (energies.length >= 5 && lowDays / energies.length >= 0.5) {
    insights.push('Meer dan de helft van je dagen had je weinig energie. Plan bewust minder, en praat er eens over met Jarvis.');
  }
  const over = moodCount.get('overstimulated') ?? 0;
  if (over >= 3) insights.push(`${over} keer overprikkeld de laatste tijd. Bouw elke dag een rustmoment in.`);
  if (!insights.length && filled.length >= 5) insights.push('Je ritme ziet er stabiel uit. Goed bezig, gewoon zo doorgaan.');

  return {
    days,
    checkedIn: filled.length,
    avgSleepMins: avgSleep === null ? null : Math.round(avgSleep),
    avgEnergy: avg(energies),
    topMood,
    insights,
  };
}

/** Begroeting volgens het uur. */
export function greeting(hour = new Date().getHours()): string {
  if (hour < 5) return 'Hey nachtuil';
  if (hour < 12) return 'Goedemorgen';
  if (hour < 18) return 'Goedemiddag';
  return 'Goedenavond';
}
