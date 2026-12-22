// Dingen waar je niet altijd aan denkt: belasting, kwartaalboekhouding,
// kleerkast. Elk heeft een vaste periode in het jaar. Binnen die periode
// vraagt Jarvis het één keer vriendelijk, en jij kiest: in je taken, al
// gedaan, later of "niet voor mij".

export type LifeReminderRealm = 'personal' | 'mariluna';

export interface LifeReminderState {
  /** cycleKey -> afgehandeld (in taken gezet of al gedaan). */
  handled?: Record<string, 'done' | 'planned'>;
  /** cycleKey -> pas weer tonen vanaf deze datum (YYYY-MM-DD). */
  snooze?: Record<string, string>;
  /** Herinneringen die je nooit meer wil zien. */
  off?: string[];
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
}

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86_400_000);
const shiftDays = (date: string, days: number) =>
  new Date(Date.parse(date + 'T00:00:00Z') + days * 86_400_000).toISOString().slice(0, 10);
const nog = (n: number) => (n <= 0 ? 'vandaag' : n === 1 ? 'morgen' : `nog ${n} dagen`);

interface Window { cycleKey: string; start: string; deadline: string }

interface ReminderDef {
  id: string;
  realm: LifeReminderRealm;
  title: string;
  taskTitle: (w: Window) => string;
  line: (daysLeft: number, w: Window) => string;
  windows: (year: number) => Window[];
}

const QUARTER_NAMES = ['eerste', 'tweede', 'derde', 'vierde'];

export const LIFE_REMINDERS: ReminderDef[] = [
  {
    id: 'personenbelasting',
    realm: 'personal',
    title: 'Belastingaangifte',
    taskTitle: () => 'Aangifte personenbelasting invullen (MyMinfin)',
    line: (d) => `De aangifte personenbelasting moet meestal rond half juli binnen via MyMinfin, ${nog(d)}. Al gedaan? Zo niet, dan zet ik het in je taken.`,
    windows: (y) => [{ cycleKey: `personenbelasting-${y}`, start: ymd(y, 6, 25), deadline: ymd(y, 7, 15) }],
  },
  {
    id: 'kwartaal-boekhouding',
    realm: 'mariluna',
    title: 'Boekhouding van het kwartaal',
    taskTitle: (w) => `Boekhouding ${w.cycleKey.slice(-2)} bijwerken (facturen + bonnetjes)`,
    line: (d, w) => `Het ${QUARTER_NAMES[Number(w.cycleKey.slice(-1)) - 1]} kwartaal zit erop. Facturen en bonnetjes al bijgewerkt? Doe je btw-aangifte, dan is de 20e de deadline (${nog(d)}).`,
    windows: (y) => [1, 2, 3, 4].map((q) => {
      const endMonth = q * 3;
      const lastDay = new Date(Date.UTC(y, endMonth, 0)).getUTCDate();
      const nextY = q === 4 ? y + 1 : y;
      const nextM = q === 4 ? 1 : endMonth + 1;
      return { cycleKey: `boekhouding-${y}-Q${q}`, start: ymd(y, endMonth, lastDay - 6), deadline: ymd(nextY, nextM, 20) };
    }),
  },
  {
    id: 'kleerkast',
    realm: 'personal',
    title: 'Kleerkast wisselen',
    taskTitle: (w) => (w.cycleKey.includes('lente') ? 'Kleerkast naar lente/zomer wisselen' : 'Kleerkast naar herfst/winter wisselen'),
    line: (_d, w) => w.cycleKey.includes('lente')
      ? 'Het wordt lichter buiten. Zin om je kast naar lente en zomer te wisselen en weg te doen wat je niet meer draagt? Een uurtje is genoeg.'
      : 'De dagen worden kouder. Zin om je kast naar herfst en winter te wisselen en even op te frissen? Een uurtje is genoeg.',
    windows: (y) => [
      { cycleKey: `kleerkast-lente-${y}`, start: ymd(y, 4, 1), deadline: ymd(y, 4, 30) },
      { cycleKey: `kleerkast-herfst-${y}`, start: ymd(y, 10, 1), deadline: ymd(y, 10, 31) },
    ],
  },
  {
    id: 'jaarafsluiting',
    realm: 'mariluna',
    title: 'Jaar afsluiten',
    taskTitle: (w) => `Mariluna-jaar ${w.cycleKey.slice(-4)} afsluiten: facturen op één plek + korte terugblik`,
    line: () => 'Het jaar loopt bijna af. Zet je facturen en bonnetjes van dit jaar op één plek en kijk even terug: wat neem je mee naar volgend jaar?',
    windows: (y) => [{ cycleKey: `jaarafsluiting-${y}`, start: ymd(y, 12, 15), deadline: ymd(y, 12, 31) }],
  },
];

/** Wat nu speelt, het dringendste eerst. */
export function dueLifeReminders(today: string, state: LifeReminderState = {}, realm?: LifeReminderRealm): DueLifeReminder[] {
  const year = Number(today.slice(0, 4));
  const off = new Set(state.off || []);
  const out: DueLifeReminder[] = [];
  for (const def of LIFE_REMINDERS) {
    if (off.has(def.id) || (realm && def.realm !== realm)) continue;
    for (const w of [...def.windows(year - 1), ...def.windows(year)]) {
      if (today < w.start || today > w.deadline) continue;
      if (state.handled?.[w.cycleKey]) continue;
      const snoozed = state.snooze?.[w.cycleKey];
      if (snoozed && today < snoozed) continue;
      const daysLeft = daysBetween(today, w.deadline);
      out.push({ id: def.id, cycleKey: w.cycleKey, realm: def.realm, title: def.title, line: def.line(daysLeft, w), taskTitle: def.taskTitle(w), deadline: w.deadline, daysLeft });
    }
  }
  return out.sort((a, b) => a.deadline.localeCompare(b.deadline));
}

/** Datum voor de taak: een paar dagen voor de deadline, maar nooit vóór vandaag. */
export function reminderTaskDate(today: string, deadline: string): string {
  const target = shiftDays(deadline, -3);
  return target < today ? today : target;
}

export function snoozeUntil(today: string, days = 3): string {
  return shiftDays(today, days);
}
