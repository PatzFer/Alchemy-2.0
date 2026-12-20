/**
 * Understands simple Dutch agenda requests without AI, e.g.
 * "Zet vrijdag om 14u tandarts in mijn agenda" or "plan morgen 9:30 tot 10:15 kapper".
 * Used when Gemini is busy, so adding an event never depends on the AI.
 * Returns null when date or start time is not clear: then nothing is guessed.
 */
export interface AgendaRequest {
  title: string;
  date: string;
  startTime: string;
  endTime: string;
}

const TRIGGER = /\b(agenda|inplannen|plan\b|afspraak (maken|inplannen|zetten))/i;
const WEEKDAYS = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
const MONTHS = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];

const pad = (n: number) => String(n).padStart(2, '0');
const fmt = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const addDays = (date: string, days: number) => {
  const d = new Date(date + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return fmt(d);
};

function findDate(text: string, today: string): { date: string; match: string } | null {
  let m = /\b(overmorgen|morgen|vandaag)\b/.exec(text);
  if (m) return { date: addDays(today, m[1] === 'vandaag' ? 0 : m[1] === 'morgen' ? 1 : 2), match: m[0] };
  m = new RegExp(`\\b(?:(volgende|komende)\\s+)?(?:op\\s+)?(${WEEKDAYS.join('|')})\\b`).exec(text);
  if (m) {
    const target = WEEKDAYS.indexOf(m[2]);
    const current = new Date(today + 'T12:00:00Z').getUTCDay();
    let diff = (target - current + 7) % 7;
    if (diff === 0) diff = 7; // "vrijdag" said on a Friday means next week
    return { date: addDays(today, diff), match: m[0] };
  }
  m = new RegExp(`\\b(?:op\\s+)?(\\d{1,2})\\s+(${MONTHS.join('|')})\\b`).exec(text);
  if (m) {
    const day = Number(m[1]);
    const month = MONTHS.indexOf(m[2]) + 1;
    let year = Number(today.slice(0, 4));
    const candidate = `${year}-${pad(month)}-${pad(day)}`;
    if (candidate < today) year += 1;
    const d = new Date(`${year}-${pad(month)}-${pad(day)}T12:00:00Z`);
    if (d.getUTCMonth() + 1 !== month) return null;
    return { date: fmt(d), match: m[0] };
  }
  m = /\b(?:op\s+)?(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/.exec(text);
  if (m) {
    const day = Number(m[1]);
    const month = Number(m[2]);
    let year = m[3] ? Number(m[3].length === 2 ? '20' + m[3] : m[3]) : Number(today.slice(0, 4));
    if (!m[3] && `${year}-${pad(month)}-${pad(day)}` < today) year += 1;
    const d = new Date(`${year}-${pad(month)}-${pad(day)}T12:00:00Z`);
    if (Number.isNaN(d.getTime()) || d.getUTCMonth() + 1 !== month) return null;
    return { date: fmt(d), match: m[0] };
  }
  return null;
}

const TIME = String.raw`(\d{1,2})(?:\s*(?:uur|u|h)\s*(\d{2})?|[:.](\d{2}))`;

function toTime(h: string, m1?: string, m2?: string): string | null {
  const hour = Number(h);
  const minute = Number(m1 || m2 || 0);
  if (hour > 23 || minute > 59) return null;
  return `${pad(hour)}:${pad(minute)}`;
}

export function parseAgendaRequest(message: string, today: string): AgendaRequest | null {
  const text = (message || '').toLowerCase().replace(/["“”]/g, ' ').trim();
  if (!TRIGGER.test(text) || !/^\d{4}-\d{2}-\d{2}$/.test(today)) return null;
  // Questions about the agenda are not requests to add something.
  if (/\?\s*$/.test(text) || /^(wat|welke|wanneer|hoeveel|heb ik|staat|staan)\b/.test(text)) return null;

  const date = findDate(text, today);
  if (!date) return null;
  let rest = text.replace(date.match, ' ');

  const range = new RegExp(`(?:van\\s+|om\\s+)?${TIME}\\s*(?:tot|-|–)\\s*${TIME}`).exec(rest);
  let startTime: string | null = null;
  let endTime: string | null = null;
  if (range) {
    startTime = toTime(range[1], range[2], range[3]);
    endTime = toTime(range[4], range[5], range[6]);
    rest = rest.replace(range[0], ' ');
  } else {
    const single = new RegExp(`(?:om\\s+)?${TIME}|om\\s+(\\d{1,2})\\b`).exec(rest);
    if (single) {
      startTime = single[1] ? toTime(single[1], single[2], single[3]) : toTime(single[4]);
      rest = rest.replace(single[0], ' ');
    }
  }
  if (!startTime) return null;
  if (!endTime || endTime <= startTime) {
    const [h, m] = startTime.split(':').map(Number);
    endTime = h >= 23 ? '23:59' : `${pad(h + 1)}:${pad(m)}`;
  }

  const title = rest
    .replace(/\b(kan je|kun je|wil je|jarvis|aub|alsjeblieft|graag|even|zet|plan|inplannen|afspraak maken|afspraak zetten)\b/g, ' ')
    .replace(/\b(in|op|naar)\s+(mijn|de|m'n)\s+(google\s+)?agenda\b/g, ' ')
    .replace(/\bagenda\b/g, ' ')
    .replace(/\b(op|om|voor|in|een)\b(?=\s*$)/g, ' ')
    .replace(/^\s*(een|de|het|op|om)\b/, ' ')
    .replace(/[.!?,]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!title) return null;
  return { title: title.charAt(0).toUpperCase() + title.slice(1), date: date.date, startTime, endTime };
}
