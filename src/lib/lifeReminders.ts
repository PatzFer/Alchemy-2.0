// Dingen waar je niet altijd aan denkt: belasting, sociale bijdragen,
// kwartaalboekhouding, seizoensmomenten, abonnementen, je identiteitskaart.
// Elk heeft een vaste periode. Binnen die periode vraagt Jarvis het één keer
// vriendelijk, en jij kiest: in je taken, al gedaan, later of "niet voor mij".

export type LifeReminderRealm = 'personal' | 'mariluna';

export interface LifeContract {
  id: string;
  realm: LifeReminderRealm;
  kind: 'abo' | 'verzekering';
  name: string;
  /** Prijs per periode, in euro. */
  price?: number;
  period: 'maand' | 'jaar';
  /** Wanneer het (jaarlijks) verlengt, YYYY-MM-DD. */
  renewDate?: string;
}

export interface LifeDates {
  /** Spiraaltje geplaatst op (YYYY-MM-DD) en hoeveel jaar het werkt. */
  iudPlaced?: string;
  iudYears?: number;
  idCardExpires?: string;
  passportExpires?: string;
}

export interface LifeReminderState {
  /** cycleKey -> afgehandeld (in taken gezet of al gedaan). */
  handled?: Record<string, 'done' | 'planned'>;
  /** cycleKey -> pas weer tonen vanaf deze datum (YYYY-MM-DD). */
  snooze?: Record<string, string>;
  /** Herinneringen die je nooit meer wil zien. */
  off?: string[];
  dates?: LifeDates;
  contracts?: LifeContract[];
  /** Factureert ze aan bedrijven? Dan geldt e-facturatie (Peppol). */
  invoicesCompanies?: boolean;
  /** Wat ze zelf liet onthouden: naam + datum. */
  custom?: LifeCustomReminder[];
}

export interface LifeCustomReminder {
  id: string;
  realm: LifeReminderRealm;
  title: string;
  /** YYYY-MM-DD: de dag van het seintje. */
  date: string;
}

export interface DueLifeReminder {
  id: string;
  cycleKey: string;
  realm: LifeReminderRealm;
  title: string;
  line: string;
  taskTitle: string;
  deadline: string;
  daysLeft: number;
  /** Gevoelig: op het slot-scherm van je gsm alleen een algemene zin. */
  discreet?: boolean;
}

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86_400_000);
const shiftDays = (date: string, days: number) =>
  new Date(Date.parse(date + 'T00:00:00Z') + days * 86_400_000).toISOString().slice(0, 10);
const addYears = (date: string, years: number) => `${Number(date.slice(0, 4)) + years}${date.slice(4)}`;
const nog = (n: number) => (n <= 0 ? 'vandaag' : n === 1 ? 'morgen' : `nog ${n} dagen`);
const MONTHS = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
export const niceDate = (date: string) => `${Number(date.slice(8, 10))} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;
const euro = (n: number) => `€${Math.round(n).toLocaleString('nl-BE')}`;
const lastDayOf = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

interface Window { cycleKey: string; start: string; deadline: string; info?: Record<string, string> }

interface ReminderDef {
  id: string;
  realm: LifeReminderRealm;
  title: string;
  /** Uitleg in de lijst "Waar Jarvis aan denkt". */
  about: string;
  discreet?: boolean;
  taskTitle: (w: Window) => string;
  line: (daysLeft: number, w: Window, state: LifeReminderState) => string;
  windows: (year: number, state: LifeReminderState) => Window[];
}

/** Het wiel van het jaar. Zonnewendes en equinoxen vallen rond die dag. */
export const SEASON_MOMENTS: { id: string; name: string; md: string; about: boolean }[] = [
  { id: 'imbolc', name: 'Imbolc', md: '02-01', about: false },
  { id: 'ostara', name: 'Ostara (lente-equinox)', md: '03-20', about: true },
  { id: 'beltane', name: 'Beltane', md: '05-01', about: false },
  { id: 'litha', name: 'Litha (zomerzonnewende)', md: '06-21', about: true },
  { id: 'lughnasadh', name: 'Lughnasadh', md: '08-01', about: false },
  { id: 'mabon', name: 'Mabon (herfst-equinox)', md: '09-22', about: true },
  { id: 'samhain', name: 'Samhain', md: '10-31', about: false },
  { id: 'yule', name: 'Yule (winterzonnewende)', md: '12-21', about: true },
];

const QUARTER_NAMES = ['eerste', 'tweede', 'derde', 'vierde'];

const quarterWindows = (y: number, prefix: string, startOf: (endMonth: number) => string, deadlineOf: (q: number, endMonth: number) => string): Window[] =>
  [1, 2, 3, 4].map((q) => ({ cycleKey: `${prefix}-${y}-Q${q}`, start: startOf(q * 3), deadline: deadlineOf(q, q * 3), info: { q: String(q) } }));

const momentsIn = (y: number, months: number[]) =>
  SEASON_MOMENTS.filter((m) => months.includes(Number(m.md.slice(0, 2)))).map((m) => `${m.name} op ${niceDate(`${y}-${m.md}`)}`);

export const LIFE_REMINDERS: ReminderDef[] = [
  // ---------- Mariluna ----------
  {
    id: 'sociale-bijdragen',
    realm: 'mariluna',
    title: 'Sociale bijdragen',
    about: 'Elk kwartaal, vanaf een maand voor het einde.',
    taskTitle: (w) => `Sociale bijdragen Q${w.info?.q} betalen`,
    line: (d) => `Je sociale bijdragen van dit kwartaal moeten betaald zijn voor het einde van het kwartaal, ${nog(d)}. Al betaald?`,
    windows: (y) => quarterWindows(y, 'sociale-bijdragen', (m) => ymd(y, m, 1), (_q, m) => ymd(y, m, lastDayOf(y, m))),
  },
  {
    id: 'kwartaal-boekhouding',
    realm: 'mariluna',
    title: 'Boekhouding van het kwartaal',
    about: 'Elk kwartaal: facturen en bonnetjes op één plek.',
    taskTitle: (w) => `Boekhouding Q${w.info?.q} bijwerken (facturen + bonnetjes)`,
    line: (_d, w, s) => `Het ${QUARTER_NAMES[Number(w.info?.q) - 1]} kwartaal zit erop. Facturen en bonnetjes al op één plek?${s.invoicesCompanies ? ' Facturen aan bedrijven verstuur je via Peppol.' : ''}`,
    windows: (y) => quarterWindows(y, 'boekhouding', (m) => ymd(y, m, lastDayOf(y, m) - 6), (q, m) => (q === 4 ? ymd(y + 1, 1, 20) : ymd(y, m + 1, 20))),
  },
  {
    id: 'jaar-afronden',
    realm: 'mariluna',
    title: 'Vorig jaar afronden',
    about: 'In januari: alles van vorig jaar compleet?',
    taskTitle: (w) => `Mariluna ${w.info?.y} afronden: alle facturen en bonnetjes compleet + korte terugblik`,
    line: (_d, w) => `Is alles van ${w.info?.y} compleet, facturen en bonnetjes? Je hebt officieel tijd tot je belastingaangifte, maar nu weet je het nog. En even terugkijken: wat neem je mee?`,
    windows: (y) => [{ cycleKey: `jaar-afronden-${y - 1}`, start: ymd(y, 1, 2), deadline: ymd(y, 1, 31), info: { y: String(y - 1) } }],
  },
  {
    id: 'prijzen',
    realm: 'mariluna',
    title: 'Je prijzen herbekijken',
    about: 'Eind januari en midden juli.',
    taskTitle: () => 'Mariluna-prijzen herbekijken',
    line: () => 'Tijd om je prijzen eens te herbekijken. Klopt wat je vraagt nog met wat je geeft, en met je energie?',
    windows: (y) => [
      { cycleKey: `prijzen-${y}-jan`, start: ymd(y, 1, 20), deadline: ymd(y, 1, 31) },
      { cycleKey: `prijzen-${y}-jul`, start: ymd(y, 7, 10), deadline: ymd(y, 7, 20) },
    ],
  },
  {
    id: 'ba-verzekering',
    realm: 'mariluna',
    title: 'Beroepsaansprakelijkheid',
    about: 'In februari: heb je een verzekering die past bij wat je doet?',
    taskTitle: () => 'Beroepsaansprakelijkheidsverzekering uitzoeken of nakijken',
    line: () => 'Heb je een beroepsaansprakelijkheidsverzekering? Bij begeleiding en sessies is dat slim. Vraag eens een prijs, of kijk na of de jouwe nog past bij je aanbod.',
    windows: (y) => [{ cycleKey: `ba-verzekering-${y}`, start: ymd(y, 2, 1), deadline: ymd(y, 2, 28) }],
  },
  {
    id: 'content-kwartaal',
    realm: 'mariluna',
    title: 'Volgend kwartaal plannen',
    about: 'In de laatste maand van elk kwartaal: content voor het volgende.',
    taskTitle: (w) => `Content plannen voor ${w.info?.next}`,
    line: (_d, w) => `Tijd om ${w.info?.next} te plannen. Wat eraan komt: ${w.info?.moments}.`,
    windows: (y) => [1, 2, 3, 4].map((q) => {
      const m = q * 3;
      const nextY = q === 4 ? y + 1 : y;
      const nextMonths = q === 4 ? [1, 2, 3] : [m + 1, m + 2, m + 3];
      return {
        cycleKey: `content-kwartaal-${y}-Q${q}`,
        start: ymd(y, m, 1),
        deadline: ymd(y, m, 25),
        info: { next: `Q${q === 4 ? 1 : q + 1}`, moments: momentsIn(nextY, nextMonths).join(', ') },
      };
    }),
  },
  {
    id: 'seizoensmoment',
    realm: 'mariluna',
    title: 'Seizoensmoment over een maand',
    about: 'Een maand voor Imbolc, Ostara, Beltane, Litha, Lughnasadh, Mabon, Samhain en Yule.',
    taskTitle: (w) => `Iets voorbereiden voor ${w.info?.name}`,
    line: (_d, w) => `Over een maand is het ${w.info?.name} (${w.info?.date}). Zin om iets voor te bereiden: een post, een ritueel, een aanbod?`,
    windows: (y) => SEASON_MOMENTS.map((m) => {
      const date = `${y}-${m.md}`;
      return { cycleKey: `moment-${m.id}-${y}`, start: shiftDays(date, -31), deadline: shiftDays(date, -21), info: { name: m.name, date: niceDate(date) } };
    }),
  },
  {
    id: 'abo-overzicht',
    realm: 'mariluna',
    title: 'Je abonnementen',
    about: 'In september: welke tools gebruik je nog echt?',
    taskTitle: () => 'Mariluna-abonnementen nakijken',
    line: (_d, _w, s) => {
      const list = (s.contracts || []).filter((c) => c.realm === 'mariluna' && c.kind === 'abo');
      if (!list.length) return 'Welke tools en abonnementen betaal je voor Mariluna? Zet ze in "Abo\'s & admin", dan houd ik de verlengdata voor je bij.';
      return `Je betaalt ${yearTotal(list)} per jaar voor ${list.length} ${list.length === 1 ? 'abonnement' : 'abonnementen'}. Gebruik je ze nog allemaal?`;
    },
    windows: (y) => [{ cycleKey: `abo-overzicht-${y}`, start: ymd(y, 9, 1), deadline: ymd(y, 9, 15) }],
  },
  // ---------- Privé ----------
  {
    id: 'personenbelasting',
    realm: 'personal',
    title: 'Belastingaangifte',
    about: 'Vanaf midden juni.',
    taskTitle: () => 'Aangifte personenbelasting invullen (MyMinfin)',
    line: (d) => `De aangifte personenbelasting moet meestal rond half juli binnen via MyMinfin, ${nog(d)}. Al gedaan? Zo niet, dan zet ik het in je taken.`,
    windows: (y) => [{ cycleKey: `personenbelasting-${y}`, start: ymd(y, 6, 15), deadline: ymd(y, 7, 15) }],
  },
  {
    id: 'verzekeringen',
    realm: 'personal',
    title: 'Je verzekeringen',
    about: 'In november: kloppen ze nog?',
    taskTitle: () => 'Verzekeringen nakijken',
    line: (_d, _w, s) => {
      const list = (s.contracts || []).filter((c) => c.realm === 'personal' && c.kind === 'verzekering');
      if (!list.length) return 'Welke verzekeringen heb je? Zet ze in "Onthoud ik", dan kijk je één keer per jaar of ze nog kloppen.';
      return `Je hebt ${list.length} ${list.length === 1 ? 'verzekering' : 'verzekeringen'} (${yearTotal(list)} per jaar). Kloppen ze nog met je leven nu?`;
    },
    windows: (y) => [{ cycleKey: `verzekeringen-${y}`, start: ymd(y, 11, 1), deadline: ymd(y, 11, 20) }],
  },
  {
    id: 'mutualiteit',
    realm: 'personal',
    title: 'Terugbetaling mutualiteit',
    about: 'Eind november: attesten voor sport, bril … nog indienen?',
    taskTitle: () => 'Attesten indienen bij de mutualiteit',
    line: () => 'Doktersbezoeken gaan vanzelf, maar voor sport, een bril of zo moet je vaak zelf een attest indienen, en meestal per kalenderjaar. Nog iets liggen?',
    windows: (y) => [{ cycleKey: `mutualiteit-${y}`, start: ymd(y, 11, 20), deadline: ymd(y, 12, 20) }],
  },
  {
    id: 'rookmelders',
    realm: 'personal',
    title: 'Rookmelders testen',
    about: 'Eén keer per jaar, als de klok naar wintertijd gaat.',
    taskTitle: () => 'Rookmelders testen',
    line: () => 'De klok is verzet: goed moment om je rookmelders even te testen. Twee minuutjes.',
    windows: (y) => [{ cycleKey: `rookmelders-${y}`, start: ymd(y, 10, 25), deadline: ymd(y, 11, 15) }],
  },
  {
    id: 'kleerkast',
    realm: 'personal',
    title: 'Kleerkast nakijken',
    about: 'In het voorjaar: wat draag je nog, wat niet?',
    taskTitle: () => 'Kleerkast nakijken: wat draag ik nog?',
    line: () => 'Zin om je kast eens na te kijken? In Styling, Mijn kast, staat Kast opruimen klaar: stuk per stuk houden, twijfel of mag weg.',
    windows: (y) => [{ cycleKey: `kleerkast-${y}`, start: ymd(y, 3, 20), deadline: ymd(y, 4, 20) }],
  },
  {
    id: 'spiraal',
    realm: 'personal',
    title: 'Gezondheid',
    about: 'Vier maanden voor je spiraaltje vervangen moet (als je de datum invult).',
    discreet: true,
    taskTitle: () => 'Afspraak gynaecoloog: spiraaltje vervangen',
    line: (_d, w) => `Je spiraaltje moet rond ${w.info?.end} vervangen worden. Tijd om een afspraak bij de gynaecoloog te maken.`,
    windows: (_y, s) => {
      const placed = s.dates?.iudPlaced;
      const years = s.dates?.iudYears;
      if (!placed || !years) return [];
      const end = addYears(placed, years);
      return [{ cycleKey: `spiraal-${end}`, start: shiftDays(end, -120), deadline: end, info: { end: `${niceDate(end)} ${end.slice(0, 4)}` } }];
    },
  },
  {
    id: 'identiteitskaart',
    realm: 'personal',
    title: 'Identiteitskaart',
    about: 'Twee maanden voor ze vervalt (als je de datum invult).',
    taskTitle: () => 'Nieuwe identiteitskaart aanvragen bij de gemeente',
    line: (_d, w) => `Je identiteitskaart vervalt op ${w.info?.date}. Vraag tijdig een nieuwe aan bij je gemeente, dat duurt een paar weken.`,
    windows: (_y, s) => {
      const end = s.dates?.idCardExpires;
      return end ? [{ cycleKey: `identiteitskaart-${end}`, start: shiftDays(end, -60), deadline: end, info: { date: `${niceDate(end)} ${end.slice(0, 4)}` } }] : [];
    },
  },
  {
    id: 'paspoort',
    realm: 'personal',
    title: 'Paspoort',
    about: 'Drie maanden voor het vervalt (als je de datum invult).',
    taskTitle: () => 'Nieuw paspoort aanvragen bij de gemeente',
    line: (_d, w) => `Je paspoort vervalt op ${w.info?.date}. Plan je een reis? Sommige landen willen dat het nog 6 maanden geldig is.`,
    windows: (_y, s) => {
      const end = s.dates?.passportExpires;
      return end ? [{ cycleKey: `paspoort-${end}`, start: shiftDays(end, -90), deadline: end, info: { date: `${niceDate(end)} ${end.slice(0, 4)}` } }] : [];
    },
  },
];

/** Wat iets per jaar kost. */
export function yearTotal(list: LifeContract[]): string {
  return euro(list.reduce((sum, c) => sum + (c.price || 0) * (c.period === 'maand' ? 12 : 1), 0));
}

/** Jaarlijkse verlengingen: twee weken op voorhand een seintje. */
function contractReminders(today: string, state: LifeReminderState): DueLifeReminder[] {
  const year = Number(today.slice(0, 4));
  const out: DueLifeReminder[] = [];
  for (const c of state.contracts || []) {
    if (!c.renewDate || !/^\d{4}-\d{2}-\d{2}$/.test(c.renewDate)) continue;
    for (const y of [year, year + 1]) {
      const date = `${y}${c.renewDate.slice(4)}`;
      if (date < c.renewDate) continue;
      const start = shiftDays(date, -14);
      if (today < start || today > date) continue;
      const cycleKey = `contract-${c.id}-${date}`;
      if (state.handled?.[cycleKey] || (state.snooze?.[cycleKey] && today < state.snooze[cycleKey])) continue;
      const price = c.price ? ` (${euro(c.price)} per ${c.period})` : '';
      out.push({
        id: `contract-${c.id}`,
        cycleKey,
        realm: c.realm,
        title: c.kind === 'verzekering' ? 'Verzekering verlengt' : 'Abonnement verlengt',
        line: `${c.name} verlengt op ${niceDate(date)}${price}. Nog nodig? Zo niet, nu is het moment om op te zeggen.`,
        taskTitle: `${c.name}: houden of opzeggen?`,
        deadline: date,
        daysLeft: daysBetween(today, date),
      });
    }
  }
  return out;
}

/** Wat nu speelt, het dringendste eerst. */
export function dueLifeReminders(today: string, state: LifeReminderState = {}, realm?: LifeReminderRealm): DueLifeReminder[] {
  const year = Number(today.slice(0, 4));
  const off = new Set(state.off || []);
  const out: DueLifeReminder[] = [];
  for (const def of LIFE_REMINDERS) {
    if (off.has(def.id) || (realm && def.realm !== realm)) continue;
    const windows = [...def.windows(year - 1, state), ...def.windows(year, state)];
    const seen = new Set<string>();
    for (const w of windows) {
      if (seen.has(w.cycleKey)) continue;
      seen.add(w.cycleKey);
      if (today < w.start || today > w.deadline) continue;
      if (state.handled?.[w.cycleKey]) continue;
      const snoozed = state.snooze?.[w.cycleKey];
      if (snoozed && today < snoozed) continue;
      const daysLeft = daysBetween(today, w.deadline);
      out.push({ id: def.id, cycleKey: w.cycleKey, realm: def.realm, title: def.title, line: def.line(daysLeft, w, state), taskTitle: def.taskTitle(w), deadline: w.deadline, daysLeft, discreet: def.discreet });
    }
  }
  out.push(...contractReminders(today, state).filter((r) => !realm || r.realm === realm));
  for (const c of state.custom || []) {
    if ((realm && c.realm !== realm) || !/^\d{4}-\d{2}-\d{2}$/.test(c.date)) continue;
    const cycleKey = `custom-${c.id}`;
    const deadline = shiftDays(c.date, 2);
    if (today < c.date || today > deadline || state.handled?.[cycleKey]) continue;
    if (state.snooze?.[cycleKey] && today < state.snooze[cycleKey]) continue;
    out.push({ id: cycleKey, cycleKey, realm: c.realm, title: 'Herinnering', line: `Je vroeg me hieraan te denken: ${c.title}.`, taskTitle: c.title, deadline, daysLeft: daysBetween(today, deadline) });
  }
  return out.sort((a, b) => a.deadline.localeCompare(b.deadline));
}

/** Voor het lijstje "Waar Jarvis aan denkt". */
export function reminderCatalog(realm: LifeReminderRealm) {
  return LIFE_REMINDERS.filter((d) => d.realm === realm).map((d) => ({ id: d.id, title: d.id === 'spiraal' ? 'Spiraaltje vervangen' : d.title, about: d.about }));
}

/** Datum voor de taak: een paar dagen voor de deadline, maar nooit vóór vandaag. */
export function reminderTaskDate(today: string, deadline: string): string {
  const target = shiftDays(deadline, -3);
  return target < today ? today : target;
}

export function snoozeUntil(today: string, days = 3): string {
  return shiftDays(today, days);
}
