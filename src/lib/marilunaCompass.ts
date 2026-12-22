import type { MarilunaCompass, MarilunaCompassCard } from '../types';

export interface CompassQuestion { id: string; text: string; hint?: string }
export interface CompassSession { id: string; title: string; intro: string; questions: CompassQuestion[] }

/** Drie korte rondes. Een volgende ronde opent pas als de vorige af is. */
export const COMPASS_SESSIONS: CompassSession[] = [
  {
    id: 'terug', title: 'Terugkijken', intro: 'Eerst even terug naar 2025, al die weekenden op beurzen.',
    questions: [
      { id: 'energie2025', text: 'Wat gaf je in 2025 écht energie? Iets wat je meteen opnieuw zou doen.' },
      { id: 'nooitMeer', text: 'En wat wil je nooit meer elk weekend doen?', hint: 'Eerlijk mag. Niemand leest mee.' },
      { id: 'meestMariluna', text: 'Wanneer voelde je je het meest "Mariluna"?', hint: 'Een moment, een klant, een gesprek.' },
    ],
  },
  {
    id: 'nu', title: 'Nu', intro: 'Waar sta je nu, met je opleidingen en wat je ontdekt.',
    questions: [
      { id: 'leren', text: 'Wat leer je nu in je opleidingen, en waar word je nieuwsgierig van?' },
      { id: 'voorWie', text: 'Voor wie wil je er zijn? Wie zit er tegenover je als het klopt?' },
      { id: 'spiritWetenschap', text: 'Mariluna is spiritueel én wetenschappelijk. Hoe wil je dat die twee samenkomen in je werk?' },
    ],
  },
  {
    id: 'vooruit', title: 'Vooruit', intro: 'En dan: wat wil je dat Mariluna wordt?',
    questions: [
      { id: 'tijdEnergie', text: 'Hoeveel tijd en energie wil je per maand aan Mariluna geven, naast je werk?' },
      { id: 'overEenJaar', text: 'Wat moet Mariluna je over een jaar opleveren?', hint: 'Geld, gevoel, vrijheid… zeg maar.' },
    ],
  },
];

export const COMPASS_QUESTIONS: CompassQuestion[] = COMPASS_SESSIONS.flatMap((s) => s.questions);
/** Vanaf zoveel antwoorden kan Jarvis een kaart maken. */
export const MIN_ANSWERS_FOR_CARD = 6;

export function emptyCompass(): MarilunaCompass {
  return { answers: {} };
}

export function isAnswered(compass: MarilunaCompass | undefined, id: string): boolean {
  return !!compass?.answers?.[id]?.text?.trim();
}

export function answeredCount(compass: MarilunaCompass | undefined): number {
  return COMPASS_QUESTIONS.filter((q) => isAnswered(compass, q.id)).length;
}

/** Index van de eerste ronde die nog niet af is (of de laatste als alles af is). */
export function openSessionIndex(compass: MarilunaCompass | undefined): number {
  const idx = COMPASS_SESSIONS.findIndex((s) => s.questions.some((q) => !isAnswered(compass, q.id)));
  return idx === -1 ? COMPASS_SESSIONS.length - 1 : idx;
}

export function isSessionUnlocked(compass: MarilunaCompass | undefined, sessionIndex: number): boolean {
  return sessionIndex <= openSessionIndex(compass);
}

export function setAnswer(compass: MarilunaCompass | undefined, id: string, text: string, now = new Date()): MarilunaCompass {
  const base = compass || emptyCompass();
  const answers = { ...base.answers };
  const clean = text.slice(0, 2000);
  if (!clean.trim()) delete answers[id];
  else answers[id] = { ...answers[id], text: clean, answeredAt: now.toISOString().slice(0, 10) };
  return { ...base, answers };
}

const list = (v: unknown, max: number, len = 160): string[] =>
  (Array.isArray(v) ? v : [])
    .filter((x): x is string => typeof x === 'string')
    .map((x) => x.replace(/\*\*/g, '').trim().slice(0, len))
    .filter(Boolean)
    .slice(0, max);
const text = (v: unknown, len = 400): string => (typeof v === 'string' ? v.replace(/\*\*/g, '').trim().slice(0, len) : '');

/** Maakt van een AI-antwoord een veilige kaart, of null als het te mager is. */
export function sanitizeCompassCard(raw: unknown, now = new Date()): MarilunaCompassCard | null {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const card: MarilunaCompassCard = {
    wel: list(o.wel, 6),
    nietMeer: list(o.nietMeer, 5),
    voorWie: text(o.voorWie),
    waarom: text(o.waarom),
    grenzen: list(o.grenzen, 4),
    createdAt: now.toISOString().slice(0, 10),
  };
  if (card.wel.length === 0 || (!card.voorWie && !card.waarom)) return null;
  return card;
}

/** Korte samenvatting voor Jarvis (sparren en chat in Mariluna). */
export function compassForJarvis(compass: MarilunaCompass | undefined): Record<string, unknown> | undefined {
  const c = compass?.card;
  if (!c) return undefined;
  return { wel: c.wel, nietMeer: c.nietMeer, voorWie: c.voorWie, waarom: c.waarom, grenzen: c.grenzen };
}
