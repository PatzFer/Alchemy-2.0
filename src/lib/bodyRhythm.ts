/**
 * Lijfritme met een hormoonspiraal: er is (bijna) geen bloeding, dus de app
 * rekent vanaf de dag die zij zelf aanduidt als "ik voel mijn regels".
 * Alles is een schatting en wordt ook zo getoond.
 */

export type BodySign = string;

export interface SignGroup { id: string; title: string; single?: boolean; signs: { id: BodySign; label: string }[] }

/** Groepjes; bij 'single' kies je er één per dag. Oude ids blijven geldig. */
export const SIGN_GROUPS: SignGroup[] = [
  { id: 'blood', title: 'Bloed', single: true, signs: [
    { id: 'bleed_none', label: 'Geen bloed' },
    { id: 'bleed_spot', label: 'Een beetje bruin of roze' },
    { id: 'bleed_light', label: 'Licht bloedverlies' },
    { id: 'bleed_full', label: 'Echt bloed, zoals vroeger' },
  ] },
  { id: 'overall', title: 'Algemeen', single: true, signs: [
    { id: 'energetic', label: 'Goed / veel energie' },
    { id: 'fine', label: 'Gewoon oké' },
    { id: 'meh', label: 'Wat minder' },
    { id: 'bad', label: 'Slechte dag' },
  ] },
  { id: 'belly', title: 'Buik en onderlijf', signs: [
    { id: 'ovaries', label: 'Eierstokken voelbaar' },
    { id: 'cramps', label: 'Lichte krampjes' },
    { id: 'heavy', label: 'Zwaar of drukkend onderin' },
    { id: 'bloating', label: 'Opgeblazen' },
    { id: 'backache', label: 'Rugpijn onderin' },
    { id: 'discharge', label: 'Meer afscheiding' },
    { id: 'eggwhite', label: 'Afscheiding helder en rekbaar' },
  ] },
  { id: 'body', title: 'Lijf', signs: [
    { id: 'breasts', label: 'Gevoelige borsten' },
    { id: 'pimples', label: 'Puistjes' },
    { id: 'headache', label: 'Hoofdpijn' },
    { id: 'tired', label: 'Moe' },
    { id: 'badsleep', label: 'Slecht geslapen' },
    { id: 'warm', label: 'Warm of zweterig' },
  ] },
  { id: 'mind', title: 'Gevoel en hoofd', signs: [
    { id: 'moody', label: 'Prikkelbaar / kort lontje' },
    { id: 'teary', label: 'Gevoelig / snel huilen' },
    { id: 'anxious', label: 'Onrustig of angstig' },
    { id: 'withdraw', label: 'Wil me terugtrekken' },
    { id: 'social', label: 'Sociaal, zin in mensen' },
    { id: 'clear', label: 'Helder hoofd, creatief' },
    { id: 'libido_up', label: 'Zin in seks' },
    { id: 'libido_down', label: 'Geen zin in seks' },
  ] },
  { id: 'food', title: 'Eten', signs: [
    { id: 'cravings', label: 'Snoepdrang / zoetekauw' },
    { id: 'hungry', label: 'Meer honger dan anders' },
    { id: 'salty', label: 'Zin in zout' },
    { id: 'lowappetite', label: 'Weinig honger' },
  ] },
];

export const BODY_SIGNS = SIGN_GROUPS.flatMap((g) => g.signs);
export const signLabel = (id: string) => BODY_SIGNS.find((s) => s.id === id)?.label ?? id;

export interface BodyRhythmDay {
  date: string; // YYYY-MM-DD
  /** Zij duidde deze dag aan als "dit voelt als mijn regels" (dag 1). */
  periodFeel?: boolean;
  signs: BodySign[];
}

export interface BodyRhythmState {
  days: BodyRhythmDay[];
}

export type RhythmPhaseId = 'menstrual' | 'follicular' | 'ovulation' | 'luteal' | 'premenstrual';

export interface RhythmPhase {
  id: RhythmPhaseId;
  name: string;
  season: string;
  meaning: string;
  plan: string;
  move: string;
  food: string;
}

export const PHASES: Record<RhythmPhaseId, RhythmPhase> = {
  menstrual: {
    id: 'menstrual', name: 'Regelfase', season: 'winter',
    meaning: 'Je hormonen staan op hun laagst. Veel vrouwen voelen zich nu wat trager en meer naar binnen gekeerd. Dat is normaal, geen luiheid.',
    plan: 'Weinig afspraken, ruimte om te reflecteren en te plannen in plaats van te doen.',
    move: 'Wandelen, stretchen, rustige yoga. Een zware workout mag, maar hoeft niet.',
    food: 'Warm en voedend eten: soep, stoofpotjes, iets met ijzer (groene groenten, peulvruchten).',
  },
  follicular: {
    id: 'follicular', name: 'Opbouwfase', season: 'lente',
    meaning: 'Je oestrogeen stijgt. Vaak komt er meer energie, zin in nieuwe dingen en een helder hoofd.',
    plan: 'Goed moment om te starten met iets nieuws, te brainstormen en dingen op te pakken.',
    move: 'Je lijf kan meer aan: workouts, iets nieuws proberen, wat steviger trainen.',
    food: 'Fris en licht: veel groenten, eiwitten, gefermenteerde dingen.',
  },
  ovulation: {
    id: 'ovulation', name: 'Rond de eisprong', season: 'zomer',
    meaning: 'Je energie en zelfvertrouwen zitten vaak op hun hoogst. Praten, verbinden en zichtbaar zijn gaan makkelijker.',
    plan: 'Plan hier gesprekken, opnames, sociale dingen en wat je durf vraagt.',
    move: 'Je sterkste dagen: de stevigste workout van de maand past hier.',
    food: 'Licht en kleurrijk, genoeg water. Je hebt meestal minder snaaitrek.',
  },
  luteal: {
    id: 'luteal', name: 'Afbouwfase', season: 'herfst',
    meaning: 'Progesteron neemt het over. Je wordt rustiger en meer gericht op afwerken. Je lijf verbruikt wat meer, dus meer honger is normaal.',
    plan: 'Werk dingen af, ruim op, doe het detailwerk. Minder nieuwe dingen beginnen.',
    move: 'Workouts gaan nog, maar wat zachter: pilates, wandelen, matige kracht.',
    food: 'Wat meer trek is echt: kies vullend (volkoren, noten, eiwit) en een blokje pure chocolade in plaats van een hele reep.',
  },
  premenstrual: {
    id: 'premenstrual', name: 'Vlak voor je regels', season: 'late herfst',
    meaning: 'Je hormonen zakken. Snoepdrang, puistjes, opgeblazen gevoel of sneller geraakt zijn horen er vaak bij. Je bent niet "moeilijk", je lijf doet zijn ding.',
    plan: 'Minder op je bord, buffer tussen afspraken, geen grote beslissingen als het kan.',
    move: 'Rustig bewegen helpt tegen krampjes en humeur: wandelen, stretchen, yoga.',
    food: 'Magnesium (noten, pure chocolade, groene groenten), minder zout en suiker tegen het opgeblazen gevoel.',
  },
};

const DAY = 86400000;
const utc = (d: string) => { const [y, m, dd] = d.split('-').map(Number); return Date.UTC(y, m - 1, dd); };
const diff = (a: string, b: string) => Math.round((utc(b) - utc(a)) / DAY);

/** Alle dagen die zij als "regels" aanduidde, oudste eerst. Dagen vlak na elkaar (≤10 dagen) tellen als één keer. */
export function periodStarts(state?: BodyRhythmState): string[] {
  const dates = [...new Set((state?.days || []).filter((d) => d.periodFeel && /^\d{4}-\d{2}-\d{2}$/.test(d.date)).map((d) => d.date))].sort();
  const out: string[] = [];
  for (const d of dates) if (!out.length || diff(out[out.length - 1], d) > 10) out.push(d);
  return out;
}

/** Gemiddelde lengte uit haar eigen aanduidingen; zonder genoeg gegevens: een maancyclus (29,5 → 30). */
export function rhythmLength(state?: BodyRhythmState): { days: number; fromOwnData: boolean } {
  const starts = periodStarts(state);
  const lens: number[] = [];
  for (let i = 1; i < starts.length; i++) {
    const l = diff(starts[i - 1], starts[i]);
    if (l >= 20 && l <= 45) lens.push(l);
  }
  if (!lens.length) return { days: 30, fromOwnData: false };
  return { days: Math.round(lens.reduce((a, b) => a + b, 0) / lens.length), fromOwnData: true };
}

export interface RhythmEstimate {
  day: number;
  length: number;
  phase: RhythmPhase;
  certainty: 'ruw' | 'redelijk';
  certaintyText: string;
  nextStart: string;
  lastStart: string;
}

const addDays = (d: string, n: number) => new Date(utc(d) + n * DAY).toISOString().slice(0, 10);

export function phaseForDay(day: number, length: number): RhythmPhaseId {
  const ovu = length - 14; // eisprong ±14 dagen voor de volgende regels
  if (day <= 5) return 'menstrual';
  if (day < ovu - 1) return 'follicular';
  if (day <= ovu + 1) return 'ovulation';
  if (day > length - 5) return 'premenstrual';
  return 'luteal';
}

export function estimateRhythm(state: BodyRhythmState | undefined, today: string): RhythmEstimate | null {
  const starts = periodStarts(state);
  const last = [...starts].reverse().find((s) => s <= today);
  if (!last) return null;
  const { days: length, fromOwnData } = rhythmLength(state);
  const since = diff(last, today);
  if (since > 75) return null; // te lang geleden: eerst een nieuwe aanduiding
  const day = (since % length) + 1;
  const cycles = periodStarts(state).length;
  const certainty = fromOwnData && cycles >= 3 ? 'redelijk' : 'ruw';
  return {
    day, length, phase: PHASES[phaseForDay(day, length)], certainty,
    certaintyText: certainty === 'redelijk'
      ? `Geschat op jouw eigen ritme van ongeveer ${length} dagen.`
      : `Ruwe schatting: ik reken voorlopig met ${length} dagen (ongeveer een maancyclus). Hoe vaker je je regels aanduidt, hoe juister.`,
    lastStart: last,
    nextStart: addDays(last, Math.ceil((since + 1) / length) * length),
  };
}

export function toggleSign(state: BodyRhythmState | undefined, date: string, sign: BodySign): BodyRhythmState {
  const days = [...(state?.days || [])];
  const i = days.findIndex((d) => d.date === date);
  const cur = i >= 0 ? days[i] : { date, signs: [] as BodySign[] };
  let signs = cur.signs.includes(sign) ? cur.signs.filter((s) => s !== sign) : [...cur.signs, sign];
  // In een groep met één keuze vervangt een nieuwe keuze de vorige.
  const group = SIGN_GROUPS.find((g) => g.signs.some((x) => x.id === sign));
  if (group?.single && !cur.signs.includes(sign)) signs = signs.filter((s) => s === sign || !group.signs.some((x) => x.id === s));
  // Licht of echt bloed: dan voelt die dag vanzelf als je regels.
  const next = { ...cur, signs, ...((sign === 'bleed_light' || sign === 'bleed_full') && signs.includes(sign) ? { periodFeel: true } : {}) };
  if (i >= 0) days[i] = next; else days.push(next);
  return { days: days.filter((d) => d.periodFeel || d.signs.length).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 400) };
}

export function setPeriodFeel(state: BodyRhythmState | undefined, date: string, on: boolean): BodyRhythmState {
  const days = [...(state?.days || [])];
  const i = days.findIndex((d) => d.date === date);
  if (i >= 0) days[i] = { ...days[i], periodFeel: on }; else days.push({ date, periodFeel: on, signs: [] });
  return { days: days.filter((d) => d.periodFeel || d.signs.length).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 400) };
}

/** De fases als blokjes over één cyclus: [eerste dag, laatste dag]. */
export function phaseSegments(length: number): { id: RhythmPhaseId; from: number; to: number }[] {
  const out: { id: RhythmPhaseId; from: number; to: number }[] = [];
  for (let d = 1; d <= length; d++) {
    const id = phaseForDay(d, length);
    const last = out[out.length - 1];
    if (last && last.id === id) last.to = d; else out.push({ id, from: d, to: d });
  }
  return out;
}

/** Wat komt er nog deze cyclus: de volgende fases met hun startdatum. */
export function upcomingPhases(est: RhythmEstimate): { id: RhythmPhaseId; name: string; date: string }[] {
  const cycleStart = addDays(est.nextStart, -est.length);
  return phaseSegments(est.length)
    .filter((seg) => seg.from > est.day)
    .map((seg) => ({ id: seg.id, name: PHASES[seg.id].name, date: addDays(cycleStart, seg.from - 1) }));
}

export const daysUntil = (from: string, to: string) => diff(from, to);
