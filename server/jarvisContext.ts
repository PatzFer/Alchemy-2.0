/**
 * Keeps Jarvis' context small enough for one question, whatever the browser sends.
 * A whole Google agenda once made the Privé prompt too big, so Jarvis refused.
 */
const LIMITS: Record<string, number> = {
  calendarEvents: 40,
  tasks: 60,
  projects: 30,
  ideas: 40,
  goals: 20,
  intentions: 14,
  offerings: 30,
  memoryItems: 30,
  dailyCheckIns: 7,
};

const MAX_TEXT = 400;

function trimValue(value: unknown): unknown {
  if (typeof value === 'string') return value.length > MAX_TEXT ? value.slice(0, MAX_TEXT) + '…' : value;
  if (Array.isArray(value)) return value.slice(0, 60).map(trimValue);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, trimValue(v)]));
  }
  return value;
}

export function compactJarvisContext<T>(context: T): T {
  if (!context || typeof context !== 'object' || Array.isArray(context)) return context;
  const out: Record<string, unknown> = { ...(context as Record<string, unknown>) };
  const today = typeof out.currentDate === 'string' ? out.currentDate : '';
  if (Array.isArray(out.calendarEvents) && today) {
    out.calendarEvents = (out.calendarEvents as any[])
      .filter((e) => !e?.date || e.date >= today)
      .sort((a, b) => String(a?.date || '').localeCompare(String(b?.date || '')));
  }
  if (Array.isArray(out.tasks)) out.tasks = (out.tasks as any[]).filter((t) => t?.status !== 'completed');
  for (const [key, limit] of Object.entries(LIMITS)) {
    if (Array.isArray(out[key])) out[key] = (out[key] as unknown[]).slice(0, limit);
  }
  for (const key of Object.keys(out)) out[key] = trimValue(out[key]);
  return out as T;
}
