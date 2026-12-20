/**
 * Approximate moon phase (mean synodic month from the January 2000 new moon).
 * Accurate to roughly half a day: meant as a natural rhythm for reflection and
 * planning, not as an astronomical almanac.
 */
const SYNODIC_MONTH = 29.530588853;
const KNOWN_NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);
const DAY_MS = 86_400_000;

export type MoonPhaseKey =
  | 'new' | 'waxing_crescent' | 'first_quarter' | 'waxing_gibbous'
  | 'full' | 'waning_gibbous' | 'last_quarter' | 'waning_crescent';

const PHASES: { key: MoonPhaseKey; name: string; emoji: string }[] = [
  { key: 'new', name: 'Nieuwe maan', emoji: '🌑' },
  { key: 'waxing_crescent', name: 'Wassende sikkel', emoji: '🌒' },
  { key: 'first_quarter', name: 'Eerste kwartier', emoji: '🌓' },
  { key: 'waxing_gibbous', name: 'Wassende maan', emoji: '🌔' },
  { key: 'full', name: 'Volle maan', emoji: '🌕' },
  { key: 'waning_gibbous', name: 'Afnemende maan', emoji: '🌖' },
  { key: 'last_quarter', name: 'Laatste kwartier', emoji: '🌗' },
  { key: 'waning_crescent', name: 'Afnemende sikkel', emoji: '🌘' },
];

/** Gentle content/planning themes per phase (symbolic, not prescriptive). */
export const MOON_THEMES: Record<MoonPhaseKey, string> = {
  new: 'Intenties zetten, rustig beginnen, plannen maken.',
  waxing_crescent: 'Eerste stappen zetten, ideeën laten groeien.',
  first_quarter: 'Doorzetten en keuzes maken.',
  waxing_gibbous: 'Verfijnen en voorbereiden op zichtbaarheid.',
  full: 'Zichtbaar zijn, delen, vieren en oogsten.',
  waning_gibbous: 'Dankbaarheid, kennis delen, terugblikken.',
  last_quarter: 'Loslaten, opruimen, reinigen.',
  waning_crescent: 'Rust, reflectie en herstel.',
};

export interface MoonInfo {
  key: MoonPhaseKey;
  name: string;
  emoji: string;
  /** 0..1 through the cycle, 0 = new moon, 0.5 = full moon. */
  phase: number;
  /** Percentage of the disc lit. */
  illumination: number;
  theme: string;
}

export function getMoonPhase(date: Date = new Date()): MoonInfo {
  const daysSince = (date.getTime() - KNOWN_NEW_MOON) / DAY_MS;
  const phase = (((daysSince % SYNODIC_MONTH) + SYNODIC_MONTH) % SYNODIC_MONTH) / SYNODIC_MONTH;
  const illumination = Math.round(((1 - Math.cos(2 * Math.PI * phase)) / 2) * 100);
  const p = PHASES[Math.round(phase * 8) % 8];
  return { ...p, phase, illumination, theme: MOON_THEMES[p.key] };
}

/** Moon for a date-only string (YYYY-MM-DD), evaluated at local noon. */
export function getMoonPhaseForDateString(value: string): MoonInfo | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
  if (!m) return null;
  return getMoonPhase(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12));
}

const toDateString = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** The next new moon and full moon on or after `from` (local calendar dates). */
export function getUpcomingMoonEvents(from: Date = new Date()): { newMoon: string; fullMoon: string } {
  const daysSince = (from.getTime() - KNOWN_NEW_MOON) / DAY_MS;
  const age = ((daysSince % SYNODIC_MONTH) + SYNODIC_MONTH) % SYNODIC_MONTH;
  const half = SYNODIC_MONTH / 2;
  const toNew = SYNODIC_MONTH - age;
  const toFull = age <= half ? half - age : SYNODIC_MONTH - age + half;
  return {
    newMoon: toDateString(new Date(from.getTime() + toNew * DAY_MS)),
    fullMoon: toDateString(new Date(from.getTime() + toFull * DAY_MS)),
  };
}
