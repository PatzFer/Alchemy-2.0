/**
 * Klein dagritueel (Privé): 's ochtends je Lenormand-kaart en één zin intentie,
 * 's avonds één zin terugblik. Na een tijd zie je er patronen in.
 */
import type { DailyCheckIn, DailyIntention } from '../types';
import { ENERGY_VALUE } from './checkIn';
import { tarotOf } from './tarot';

export interface DailyRitual {
  date: string; // YYYY-MM-DD
  card?: number; // 1–36 (oude Lenormand-kaarten)
  /** Tarotkaart van de dag, 0–21 (grote arcana). */
  tarot?: number;
  drawnAt?: string;
  eveningLine?: string;
  intentionKept?: 'ja' | 'half' | 'nee';
  eveningAt?: string;
}

export interface LenormandCard {
  n: number;
  name: string;
  keyword: string;
  today: string;
}

/** De 36 klassieke Lenormand-kaarten, met een nuchtere duiding voor vandaag. */
export const LENORMAND: LenormandCard[] = [
  { n: 1, name: 'De Ruiter', keyword: 'nieuws, beweging', today: 'Er komt iets in beweging. Reageer op dat berichtje dat je al even laat liggen.' },
  { n: 2, name: 'De Klaver', keyword: 'klein geluk', today: 'Een klein kansje. Niet te lang over nadenken, gewoon pakken.' },
  { n: 3, name: 'Het Schip', keyword: 'reizen, verlangen', today: 'Zin in verder weg? Zet één ding op je lijstje dat naar avontuur ruikt.' },
  { n: 4, name: 'Het Huis', keyword: 'thuis, basis', today: 'Zorg vandaag voor je nest. Eén hoekje opruimen telt al.' },
  { n: 5, name: 'De Boom', keyword: 'gezondheid, groei', today: 'Traag groeien is ook groeien. Water, buitenlucht, op tijd slapen.' },
  { n: 6, name: 'De Wolken', keyword: 'twijfel, onduidelijk', today: 'Het is wat mistig. Geen grote beslissingen nodig vandaag.' },
  { n: 7, name: 'De Slang', keyword: 'omweg, slimheid', today: 'De rechte weg is niet altijd de snelste. Kijk eens om de hoek.' },
  { n: 8, name: 'De Doodskist', keyword: 'afsluiten, rust', today: 'Iets mag af. Sluit een klusje of een gedachte bewust af.' },
  { n: 9, name: 'Het Boeket', keyword: 'cadeau, waardering', today: 'Geef of krijg een compliment. Meen het wel.' },
  { n: 10, name: 'De Zeis', keyword: 'snelle keuze', today: 'Knoop doorhakken. Kort en duidelijk, en dan door.' },
  { n: 11, name: 'De Roede', keyword: 'gesprek, wrijving', today: 'Een gesprek kan schuren. Zeg wat je denkt, zonder te slaan.' },
  { n: 12, name: 'De Vogels', keyword: 'praten, zenuwen', today: 'Veel gebabbel in je hoofd? Schrijf het neer of bel iemand.' },
  { n: 13, name: 'Het Kind', keyword: 'nieuw begin, speels', today: 'Begin klein en speels. Iets nieuws mag onhandig zijn.' },
  { n: 14, name: 'De Vos', keyword: 'werk, slim zijn', today: 'Werk slim, niet hard. Wat kan eenvoudiger?' },
  { n: 15, name: 'De Beer', keyword: 'kracht, geld', today: 'Sta in je kracht. Ook over geld mag je duidelijk zijn.' },
  { n: 16, name: 'De Ster', keyword: 'hoop, richting', today: 'Kijk even naar het grotere plaatje. Waar wil je naartoe?' },
  { n: 17, name: 'De Ooievaar', keyword: 'verandering', today: 'Iets verandert. Beweeg mee in plaats van tegen te stribbelen.' },
  { n: 18, name: 'De Hond', keyword: 'vriendschap, trouw', today: 'Een goede vriend(in) verdient een berichtje vandaag.' },
  { n: 19, name: 'De Toren', keyword: 'grenzen, alleen zijn', today: 'Bewaak je grenzen. Even alleen zijn is geen luxe.' },
  { n: 20, name: 'De Tuin', keyword: 'mensen, buiten', today: 'Ga naar buiten of tussen de mensen. Je hoeft niet te shinen.' },
  { n: 21, name: 'De Berg', keyword: 'obstakel, geduld', today: 'Iets zit vast. Eén klein stapje omhoog is genoeg.' },
  { n: 22, name: 'De Wegen', keyword: 'keuze', today: 'Twee kanten op? Kies wat lichter voelt, niet wat moet.' },
  { n: 23, name: 'De Muizen', keyword: 'kleine lekjes', today: 'Wat knaagt aan je energie? Eén lekje dichten.' },
  { n: 24, name: 'Het Hart', keyword: 'liefde, zachtheid', today: 'Wees zacht voor jezelf. En voor wie je graag ziet.' },
  { n: 25, name: 'De Ring', keyword: 'afspraak, verbinding', today: 'Kom een afspraak na, ook die met jezelf.' },
  { n: 26, name: 'Het Boek', keyword: 'kennis, geheim', today: 'Leer iets kleins. Of hou iets lekker voor jezelf.' },
  { n: 27, name: 'De Brief', keyword: 'bericht, papierwerk', today: 'Dat mailtje of formulier: nu even doen, dan is het weg.' },
  { n: 28, name: 'De Man', keyword: 'een man, actie', today: 'Een man speelt een rol vandaag. Of je eigen daadkracht.' },
  { n: 29, name: 'De Vrouw', keyword: 'jij, intuïtie', today: 'Dit gaat over jou. Luister naar je buikgevoel.' },
  { n: 30, name: 'De Lelies', keyword: 'rust, rijpheid', today: 'Rustig aan. Wijsheid komt niet met haast.' },
  { n: 31, name: 'De Zon', keyword: 'succes, energie', today: 'Goeie energie vandaag. Gebruik ze voor iets wat je uitstelde.' },
  { n: 32, name: 'De Maan', keyword: 'gevoel, erkenning', today: 'Je gevoel klopt. En je mag gezien worden voor wat je doet.' },
  { n: 33, name: 'De Sleutel', keyword: 'oplossing', today: 'De oplossing ligt dichterbij dan je denkt. Probeer het gewoon.' },
  { n: 34, name: 'De Vissen', keyword: 'geld, overvloed', today: 'Goeie dag om naar je centjes of je Mariluna-aanbod te kijken.' },
  { n: 35, name: 'Het Anker', keyword: 'stabiliteit', today: 'Blijf bij wat werkt. Volhouden is vandaag de kunst.' },
  { n: 36, name: 'Het Kruis', keyword: 'last, betekenis', today: 'Iets weegt. Draag het niet alleen, en niet de hele dag.' },
];

export const cardOf = (n?: number) => LENORMAND.find((c) => c.n === n);

/** Willekeurige kaart, liefst niet dezelfde als gisteren. */
export function drawCard(rand: () => number = Math.random, avoid?: number): number {
  for (let i = 0; i < 5; i++) {
    const n = 1 + Math.floor(rand() * 36);
    if (n !== avoid) return Math.min(36, n);
  }
  return avoid === 1 ? 2 : 1;
}

export type RitualMoment = 'morning' | 'day' | 'evening';

/** Ochtend tot 12u, avond vanaf 18u. */
export const ritualMoment = (hour: number): RitualMoment => (hour < 12 ? 'morning' : hour >= 18 ? 'evening' : 'day');

export function upsertRitual(list: DailyRitual[] = [], date: string, patch: Partial<DailyRitual>): DailyRitual[] {
  const cur = list.find((r) => r.date === date) || { date };
  const next = { ...cur, ...patch, date };
  return [next, ...list.filter((r) => r.date !== date)].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 90);
}

const addDays = (date: string, n: number) => {
  const [y, m, d] = date.split('-').map(Number);
  const x = new Date(y, m - 1, d + n, 12);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};

const touched = (r?: DailyRitual, intention?: DailyIntention) => !!(r && (r.card || typeof r.tarot === 'number' || r.eveningLine || r.intentionKept)) || !!intention;

/** Hoeveel dagen op rij je iets van je ritueel deed (vandaag telt mee als je al bezig bent). */
export function ritualStreak(rituals: DailyRitual[] = [], intentions: DailyIntention[] = [], today: string): number {
  const byDate = new Map(rituals.map((r) => [r.date, r]));
  const intByDate = new Map(intentions.filter((i) => i.realm === 'personal').map((i) => [i.date, i]));
  let day = touched(byDate.get(today), intByDate.get(today)) ? today : addDays(today, -1);
  let n = 0;
  while (touched(byDate.get(day), intByDate.get(day)) && n < 400) { n++; day = addDays(day, -1); }
  return n;
}

export interface RitualPattern { text: string }

/** Wat valt op in de laatste 30 dagen? Alleen als er genoeg is om iets te zeggen. */
export function ritualPatterns(rituals: DailyRitual[] = [], checkIns: DailyCheckIn[] = [], today: string): RitualPattern[] {
  const from = addDays(today, -29);
  const recent = rituals.filter((r) => r.date >= from && r.date <= today);
  const judged = recent.filter((r) => r.intentionKept);
  const out: RitualPattern[] = [];
  if (judged.length >= 5) {
    const ja = judged.filter((r) => r.intentionKept === 'ja').length;
    const half = judged.filter((r) => r.intentionKept === 'half').length;
    out.push({ text: `Van je laatste ${judged.length} intenties lukten er ${ja} helemaal en ${half} half.` });

    // Lukt het beter op dagen met meer energie?
    const energyOf = new Map(checkIns.filter((c) => c.energy).map((c) => [c.date, ENERGY_VALUE[c.energy!]]));
    const withEnergy = judged.filter((r) => energyOf.has(r.date));
    const high = withEnergy.filter((r) => energyOf.get(r.date)! >= 4);
    const low = withEnergy.filter((r) => energyOf.get(r.date)! <= 2);
    const rate = (xs: DailyRitual[]) => xs.filter((r) => r.intentionKept === 'ja').length / xs.length;
    if (high.length >= 3 && low.length >= 3) {
      const h = rate(high), l = rate(low);
      if (h - l >= 0.3) out.push({ text: 'Op dagen met veel energie lukt je intentie duidelijk vaker. Hou ze klein op moe-dagen.' });
      else if (l - h >= 0.3) out.push({ text: 'Opvallend: op moe-dagen lukt je intentie juist vaker. Kleine intenties werken voor jou.' });
    }

    // Weekdag die eruit springt (minstens 3 keer gemeten).
    const days = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
    const perDay = new Map<number, DailyRitual[]>();
    judged.forEach((r) => { const [y, m, d] = r.date.split('-').map(Number); const wd = new Date(y, m - 1, d, 12).getDay(); perDay.set(wd, [...(perDay.get(wd) || []), r]); });
    const worst = [...perDay.entries()].filter(([, xs]) => xs.length >= 3).map(([wd, xs]) => ({ wd, r: rate(xs) })).sort((a, b) => a.r - b.r)[0];
    if (worst && worst.r <= 0.2) out.push({ text: `Op ${days[worst.wd]} blijft je intentie meestal liggen. Misschien daar een mini-intentie kiezen?` });
  }
  // Tarot (nieuw) en Lenormand (oud) apart tellen, ze hebben elk hun eigen nummers.
  const count = new Map<string, { n: number; name: string; keyword: string }>();
  for (const r of recent) {
    const c = typeof r.tarot === 'number' ? tarotOf(r.tarot) : r.card ? cardOf(r.card) : undefined;
    if (!c) continue;
    const key = `${typeof r.tarot === 'number' ? 't' : 'l'}${c.n}`;
    const prev = count.get(key);
    count.set(key, { n: (prev?.n || 0) + 1, name: c.name, keyword: c.keyword });
  }
  const top = [...count.values()].sort((a, b) => b.n - a.n)[0];
  if (top && top.n >= 3) out.push({ text: `${top.name} kwam ${top.n} keer langs deze maand. ${top.keyword[0].toUpperCase()}${top.keyword.slice(1)} speelt blijkbaar.` });
  else if (top && top.n === 2) out.push({ text: `${top.name} kwam al 2 keer langs. Hou ${top.keyword} even in het oog.` });

  // Al vanaf 3 kaarten in de laatste 7 dagen: de rode draad van je week.
  const week = recent
    .filter((r) => r.date >= addDays(today, -6))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((r) => (typeof r.tarot === 'number' ? tarotOf(r.tarot) : r.card ? cardOf(r.card) : undefined))
    .filter((c): c is NonNullable<typeof c> => Boolean(c));
  if (week.length >= 3) {
    out.unshift({ text: `Je kaarten deze week: ${week.map((c) => `${c.name} (${c.keyword})`).join(', ')}. De rode draad: van ${week[0].keyword.split(',')[0]}${week.length > 2 ? ` via ${week[Math.floor(week.length / 2)].keyword.split(',')[0]}` : ''} naar ${week[week.length - 1].keyword.split(',')[0]}.` });
  }
  return out.slice(0, 4);
}

/**
 * Een duwtje als het nodig is (ze vroeg erom: soms is ze lui).
 * Alleen 's middags/'s avonds, als er een intentie is die nog niet gelukt is.
 */
export function ritualNudge(input: { hour: number; intention?: DailyIntention; ritual?: DailyRitual; energy?: number }): string | null {
  const { hour, intention, ritual, energy } = input;
  if (!intention || intention.completed || ritual?.intentionKept) return null;
  if (hour < 14 || hour >= 21) return null;
  if (energy !== undefined && energy <= 2) return `Weinig energie vandaag, dus maak "${intention.title}" gerust kleiner. Vijf minuten telt ook.`;
  return hour < 18
    ? `"${intention.title}" staat nog open. Zet een timer op 10 minuten en begin gewoon. Stoppen mag daarna.`
    : `Nog even "${intention.title}"? Nu 10 minuten, en dan mag je met een gerust hart in de zetel.`;
}
