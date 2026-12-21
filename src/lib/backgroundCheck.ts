/**
 * Een foto-check (kleding) die doorloopt terwijl je verder klikt in de app.
 * Leeft buiten de schermen: weggaan van Styling breekt hem niet af.
 * Is Gemini even overbelast (503/504/429 of geen netwerk), dan probeert hij het
 * zelf opnieuw, met steeds iets langer wachten.
 */

export type JobStatus = 'busy' | 'waiting' | 'done' | 'failed';

export interface CheckJob<R> {
  id: string;
  status: JobStatus;
  attempt: number;
  maxAttempts: number;
  message?: string;
  photo: string;
  thumb?: string;
  note?: string;
  result?: R;
  startedAt: number;
  /** Al gezien door Patz (melding niet meer tonen). */
  seen?: boolean;
}

export interface RunOptions {
  maxAttempts?: number;
  waitsMs?: number[];
  sleep?: (ms: number) => Promise<void>;
}

const RETRY_STATUSES = new Set([0, 429, 502, 503, 504]);
const DEFAULT_WAITS = [15_000, 30_000, 60_000];

export function isRetryable(error: unknown): boolean {
  const status = (error as { status?: number })?.status;
  return status === undefined ? true : RETRY_STATUSES.has(status);
}

export function createJobStore<R>() {
  let job: CheckJob<R> | null = null;
  const listeners = new Set<(job: CheckJob<R> | null) => void>();
  let sink: ((result: R, job: CheckJob<R>) => void) | null = null;

  const set = (next: CheckJob<R> | null) => {
    job = next;
    listeners.forEach((l) => l(job));
  };

  return {
    get: () => job,
    subscribe(fn: (job: CheckJob<R> | null) => void) {
      listeners.add(fn);
      return () => { listeners.delete(fn); };
    },
    /** Waar het resultaat bewaard wordt (de app zelf), ook als het scherm weg is. */
    setSink(fn: ((result: R, job: CheckJob<R>) => void) | null) {
      sink = fn;
      return () => { if (sink === fn) sink = null; };
    },
    markSeen() {
      if (job && !job.seen && (job.status === 'done' || job.status === 'failed')) set({ ...job, seen: true });
    },
    clear() {
      if (job && (job.status === 'busy' || job.status === 'waiting')) return; // niet midden in een check
      set(null);
    },
    async start(input: { photo: string; thumb?: string; note?: string }, request: () => Promise<R>, opts: RunOptions = {}) {
      if (job && (job.status === 'busy' || job.status === 'waiting')) return job;
      const waits = opts.waitsMs ?? DEFAULT_WAITS;
      const maxAttempts = opts.maxAttempts ?? waits.length + 1;
      const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
      const id = `job-${Date.now()}`;
      set({ id, status: 'busy', attempt: 1, maxAttempts, startedAt: Date.now(), ...input });
      for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
        if (!job || job.id !== id) return null; // ondertussen gewist
        set({ ...job, status: 'busy', attempt, message: undefined });
        try {
          const result = await request();
          if (!job || job.id !== id) return null;
          const done: CheckJob<R> = { ...job, status: 'done', result, message: undefined };
          set(done);
          sink?.(result, done);
          return done;
        } catch (error) {
          if (!job || job.id !== id) return null;
          const message = error instanceof Error ? error.message : 'Dat lukte niet.';
          if (!isRetryable(error) || attempt >= maxAttempts) {
            set({ ...job, status: 'failed', message });
            return job;
          }
          const waitMs = waits[Math.min(attempt - 1, waits.length - 1)];
          set({ ...job, status: 'waiting', message: `Gemini is even druk. Ik probeer het over ${Math.round(waitMs / 1000)} seconden opnieuw (poging ${attempt + 1} van ${maxAttempts}).` });
          await sleep(waitMs);
        }
      }
      return job;
    },
  };
}
