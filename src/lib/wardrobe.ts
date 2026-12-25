import type { PersonalStyleState, WellbeingState } from '../types';
import { FACE_GUIDES, SHAPE_GUIDES, SILHOUETTES, latestMeasurementOf, resolveShape } from './styleGuide';

/** Iets wat ze zelf in haar kast zette (zonder check). */
export interface WardrobeItem {
  id: string;
  name: string;
  category: WardrobeCategory;
  colour?: string;
  /** Vrije notitie, bv. "korte sjaal, leuk in je haar". */
  note?: string;
  imageUrl?: string;
  /** Wanneer je het draagt. */
  season?: 'winter' | 'zomer' | 'tussenseizoen' | 'hele jaar';
  addedAt: string;
}

/** Extra's bij een stuk uit "Past dit bij mij?" dat ze heeft. */
export interface WardrobeMeta { note?: string; worn?: string[] }

export type WardrobeCategory = 'top' | 'broek' | 'rok' | 'jurk' | 'jas' | 'schoenen' | 'tas' | 'accessoire' | 'sieraad' | 'ander';

export const WARDROBE_CATEGORIES: { id: WardrobeCategory; label: string }[] = [
  { id: 'top', label: 'Top / trui' },
  { id: 'broek', label: 'Broek' },
  { id: 'rok', label: 'Rok' },
  { id: 'jurk', label: 'Jurk / set' },
  { id: 'jas', label: 'Jas / blazer / vest' },
  { id: 'schoenen', label: 'Schoenen' },
  { id: 'tas', label: 'Tas' },
  { id: 'accessoire', label: 'Sjaal / riem / haar' },
  { id: 'sieraad', label: 'Sieraad' },
  { id: 'ander', label: 'Iets anders' },
];

/** Eén stuk in de kast, uit welke bron ook. */
export interface WardrobePiece {
  id: string;
  name: string;
  category: string;
  colour?: string;
  note?: string;
  imageUrl?: string;
  source: 'check' | 'own';
  season?: string;
  worn: string[];
}

/** Gok de soort uit de naam van een check (bv. "Zwarte maxi-rok met split"). */
export function guessCategory(text: string): WardrobeCategory {
  const t = text.toLowerCase();
  if (/jurk|set\b|jumpsuit|overall/.test(t)) return 'jurk';
  if (/rok\b|rokje|-rok/.test(t)) return 'rok';
  if (/broek|jeans|legging|short/.test(t)) return 'broek';
  if (/blazer|jas|vest|cardigan|mantel|kimono/.test(t)) return 'jas';
  if (/schoen|laars|sandaal|sneaker|pump|hak/.test(t)) return 'schoenen';
  if (/tas\b|handtas|clutch/.test(t)) return 'tas';
  if (/sjaal|riem|haar|hoed|pet|ceintuur/.test(t)) return 'accessoire';
  if (/ketting|oorbel|armband|ring\b|sieraad/.test(t)) return 'sieraad';
  if (/top|trui|shirt|blouse|tank|bodysuit|tuniek/.test(t)) return 'top';
  return 'ander';
}

export function wardrobePieces(style?: PersonalStyleState): WardrobePiece[] {
  const meta = style?.wardrobeMeta || {};
  const fromChecks: WardrobePiece[] = (style?.evaluations || [])
    .filter((e) => e.wardrobeStatus === 'owned')
    .map((e) => ({
      id: e.id, name: e.itemTitle || 'Kledingstuk', category: guessCategory(`${e.category || ''} ${e.itemTitle || ''}`),
      note: meta[e.id]?.note, imageUrl: e.imageUrl, source: 'check' as const, worn: meta[e.id]?.worn || [],
    }));
  const own: WardrobePiece[] = (style?.wardrobe || []).map((w) => ({
    id: w.id, name: w.name, category: w.category, colour: w.colour, note: w.note, imageUrl: w.imageUrl, season: w.season, source: 'own' as const, worn: meta[w.id]?.worn || [],
  }));
  return [...own, ...fromChecks];
}

/** Wat Jarvis te zien krijgt: tekst, geen foto's (goedkoop). */
export function piecesForAi(pieces: WardrobePiece[]) {
  return pieces.slice(0, 120).map((p) => ({
    id: p.id, name: p.name.slice(0, 80), category: p.category, colour: p.colour, note: p.note?.slice(0, 120),
    lastWorn: [...p.worn].sort().pop(),
    season: p.season,
  }));
}

export function markWorn(style: PersonalStyleState, ids: string[], date: string): PersonalStyleState {
  const meta = { ...(style.wardrobeMeta || {}) };
  for (const id of ids) {
    const cur = meta[id] || {};
    const worn = [...new Set([...(cur.worn || []), date])].sort().slice(-60);
    meta[id] = { ...cur, worn };
  }
  return { ...style, wardrobeMeta: meta };
}

export function setPieceNote(style: PersonalStyleState, id: string, note: string): PersonalStyleState {
  const clean = note.trim().slice(0, 160);
  if ((style.wardrobe || []).some((w) => w.id === id)) {
    return { ...style, wardrobe: (style.wardrobe || []).map((w) => (w.id === id ? { ...w, note: clean || undefined } : w)) };
  }
  const meta = { ...(style.wardrobeMeta || {}) };
  meta[id] = { ...(meta[id] || {}), note: clean || undefined };
  return { ...style, wardrobeMeta: meta };
}

/** Haar vorm en kleuren in woorden, voor Jarvis. */
export function styleSummary(style?: PersonalStyleState, wellbeing?: WellbeingState) {
  if (!style) return undefined;
  const shape = resolveShape(style, latestMeasurementOf(wellbeing?.bodyMeasurementHistory), wellbeing?.progressLogs);
  const guide = SHAPE_GUIDES[shape.code];
  const colours = style.colourAnalysis;
  return {
    bodyShape: guide.name,
    worksWell: guide.good.map((id) => SILHOUETTES[id].name),
    lessGood: guide.lessGood.map((id) => SILHOUETTES[id].name),
    colourType: colours?.season,
    bestColours: colours?.bestColours.map((c) => c.name),
    avoidNearFace: colours?.avoidColours.map((c) => c.name),
    faceShape: style.faceShape ? FACE_GUIDES[style.faceShape].name : undefined,
  };
}

export const seasonNl = (d = new Date()) => { const m = d.getMonth() + 1; return m >= 3 && m <= 5 ? 'lente' : m >= 6 && m <= 8 ? 'zomer' : m >= 9 && m <= 11 ? 'herfst' : 'winter'; };
