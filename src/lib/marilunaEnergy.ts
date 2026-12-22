import type { EnergyKind, MarilunaEnergyEntry, MarilunaEnergyState } from '../types';

export const ENERGY_KINDS: { id: EnergyKind; label: string; plural: string }[] = [
  { id: 'beurs', label: 'Beurs', plural: 'beurzen' },
  { id: 'sessie', label: 'Sessie', plural: 'sessies' },
  { id: 'workshop', label: 'Workshop', plural: 'workshops' },
  { id: 'product', label: 'Product', plural: 'producten' },
  { id: 'anders', label: 'Anders', plural: 'andere dingen' },
];

export const ENERGY_LEVELS: { value: MarilunaEnergyEntry['energy']; emoji: string; label: string }[] = [
  { value: -2, emoji: '😩', label: 'Leeg' },
  { value: -1, emoji: '😕', label: 'Moe' },
  { value: 0, emoji: '😐', label: 'Gewoon' },
  { value: 1, emoji: '🙂', label: 'Goed' },
  { value: 2, emoji: '✨', label: 'Vol energie' },
];

export const kindInfo = (kind: EnergyKind) => ENERGY_KINDS.find((k) => k.id === kind) || ENERGY_KINDS[4];

export function emptyEnergyState(): MarilunaEnergyState {
  return { entries: [], limits: {} };
}

/** Maakt opgeslagen gegevens veilig (oude of kapotte waarden worden weggelaten). */
export function normalizeEnergyState(raw: unknown): MarilunaEnergyState {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>;
  const kinds = new Set(ENERGY_KINDS.map((k) => k.id));
  const entries = (Array.isArray(o.entries) ? o.entries : []).filter(
    (e: any) => e && typeof e.id === 'string' && typeof e.date === 'string' && kinds.has(e.kind) && [-2, -1, 0, 1, 2].includes(e.energy),
  );
  const limits: MarilunaEnergyState['limits'] = {};
  for (const k of kinds) {
    const v = Number(o.limits?.[k]);
    if (Number.isFinite(v) && v > 0) limits[k] = Math.round(v);
  }
  return { entries, limits };
}

const monthOf = (date: string) => date.slice(0, 7);

export function countInMonth(entries: MarilunaEnergyEntry[], kind: EnergyKind, month: string): number {
  return entries.filter((e) => e.kind === kind && monthOf(e.date) === month).length;
}

/** Waarschuwingen voor elke maand waarin je over je eigen grens gaat (nu en gepland). */
export function limitWarnings(state: MarilunaEnergyState, fromMonth: string): string[] {
  const out: string[] = [];
  const months = [...new Set(state.entries.map((e) => monthOf(e.date)))].filter((m) => m >= fromMonth).sort();
  for (const month of months) {
    for (const k of ENERGY_KINDS) {
      const limit = state.limits[k.id];
      if (!limit) continue;
      const n = countInMonth(state.entries, k.id, month);
      if (n > limit) out.push(`${monthLabel(month)}: ${n} ${k.plural}, je eigen grens is ${limit}.`);
    }
  }
  return out;
}

/** Wat zou deze nieuwe regel doen met je grens? (voor bij het toevoegen) */
export function wouldExceed(state: MarilunaEnergyState, kind: EnergyKind, date: string): string | null {
  const limit = state.limits[kind];
  if (!limit || !date) return null;
  const n = countInMonth(state.entries, kind, monthOf(date)) + 1;
  return n > limit ? `Dit wordt ${kindInfo(kind).label.toLowerCase()} nummer ${n} in ${monthLabel(monthOf(date))}. Je eigen grens is ${limit}. Mag, maar weet het.` : null;
}

export interface KindSummary {
  kind: EnergyKind;
  count: number;
  revenue: number;
  hours: number;
  /** Gemiddelde energie (-2 … 2), alleen van wat al voorbij is. */
  avgEnergy: number | null;
  perHour: number | null;
}

/** Overzicht per soort, alleen van wat al gebeurd is (datum t/m vandaag). */
export function summarize(entries: MarilunaEnergyEntry[], today: string): KindSummary[] {
  const past = entries.filter((e) => e.date <= today);
  return ENERGY_KINDS.map((k) => {
    const list = past.filter((e) => e.kind === k.id);
    const revenue = list.reduce((s, e) => s + (e.revenue || 0), 0);
    const hours = list.reduce((s, e) => s + (e.hours || 0), 0);
    return {
      kind: k.id,
      count: list.length,
      revenue: Math.round(revenue * 100) / 100,
      hours: Math.round(hours * 10) / 10,
      avgEnergy: list.length ? Math.round((list.reduce((s, e) => s + e.energy, 0) / list.length) * 10) / 10 : null,
      perHour: hours > 0 ? Math.round((revenue / hours) * 100) / 100 : null,
    };
  }).filter((s) => s.count > 0);
}

export function energyWord(avg: number | null): string {
  if (avg === null) return '';
  if (avg >= 1) return 'geeft energie';
  if (avg > -0.5) return 'neutraal';
  return 'kost energie';
}

const MONTHS = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return `${MONTHS[(m || 1) - 1]} ${y}`;
}

/** Korte samenvatting voor Jarvis, alleen cijfers per soort. */
export function energyForJarvis(state: MarilunaEnergyState | undefined, today: string): Record<string, unknown> | undefined {
  if (!state || state.entries.length === 0) return undefined;
  return {
    perSoort: summarize(state.entries, today).map((s) => ({ soort: s.kind, aantal: s.count, opbrengst: s.revenue, euroPerUur: s.perHour, energie: energyWord(s.avgEnergy) })),
    grenzenPerMaand: state.limits,
  };
}
