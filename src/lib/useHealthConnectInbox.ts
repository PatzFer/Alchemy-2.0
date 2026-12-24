/**
 * Haalt wat het Alchemy Gezondheid-appje heeft doorgestuurd op en zet het in Privé.
 * Bij openen, elke 15 minuten en wanneer je de app terug opent.
 * Toepassen is herhaalbaar zonder dubbels; pas daarna wordt de inbox leeggemaakt.
 */
import { useCallback, useEffect, useRef } from 'react';
import type { AppState } from './storage';
import { applyHcRecords, mergeStepsLog } from './healthConnectSync';
import { ackInbox, fetchInbox, registerSyncRunner } from './healthConnectClient';

const INTERVAL_MS = 15 * 60 * 1000;
const ACK_DELAY_MS = 20 * 1000; // even wachten zodat je opslag zeker bijgewerkt is

function localDate(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function describeSyncResult(summary: { weighIns: number; sessions: number; stepsDays: number } | null): string {
  if (!summary) return 'Niets nieuws. Je telefoon stuurt elke paar uur, dus misschien straks.';
  const parts: string[] = [];
  if (summary.weighIns) parts.push(summary.weighIns === 1 ? '1 weging' : `${summary.weighIns} wegingen`);
  if (summary.sessions) parts.push(summary.sessions === 1 ? '1 training' : `${summary.sessions} trainingen`);
  if (summary.stepsDays) parts.push(summary.stepsDays === 1 ? 'stappen van 1 dag' : `stappen van ${summary.stepsDays} dagen`);
  return parts.length ? `Binnen: ${parts.join(', ')}.` : 'Niets nieuws. Je telefoon stuurt elke paar uur, dus misschien straks.';
}

export function useHealthConnectInbox(setState: (updater: (prev: AppState) => AppState) => void, enabled: boolean) {
  const busy = useRef(false);

  const pull = useCallback(async (): Promise<string> => {
    if (busy.current) return 'Ik ben al bezig, momentje.';
    busy.current = true;
    try {
      const items = await fetchInbox();
      if (!items.length) return describeSyncResult(null);
      const today = localDate();
      let summary: { weighIns: number; sessions: number; stepsDays: number } | null = null;
      setState((prev) => {
        const result = applyHcRecords(
          { progressLogs: prev.wellbeing.progressLogs, movementHistory: prev.wellbeing.movementHistory, today },
          items.map((i) => i.record),
        );
        summary = result.summary;
        const hc = prev.integrations.healthConnect;
        const sameDay = hc.stepsDate === today;
        const todaySteps = result.todaySteps !== undefined
          ? Math.max(result.todaySteps, sameDay ? hc.todaySteps ?? 0 : 0)
          : sameDay ? hc.todaySteps : undefined;
        return {
          ...prev,
          wellbeing: { ...prev.wellbeing, progressLogs: result.progressLogs, movementHistory: result.movementHistory },
          integrations: {
            ...prev.integrations,
            healthConnect: {
              ...hc,
              status: 'connected',
              platform: 'android',
              nativeSync: true,
              lastSync: new Date().toISOString(),
              todaySteps,
              stepsToday: todaySteps,
              stepsDate: todaySteps !== undefined ? today : undefined,
              stepsLog: mergeStepsLog(hc.stepsLog, { ...result.stepsByDate, ...(todaySteps !== undefined ? { [today]: todaySteps } : {}) }, today),
              error: undefined,
            },
          },
        };
      });
      const ids = items.map((i) => i.id);
      setTimeout(() => { ackInbox(ids).catch(() => {}); }, ACK_DELAY_MS);
      return describeSyncResult(summary);
    } catch (e) {
      const status = (e as { status?: number }).status;
      if (status === 401) return 'Log eerst even in.';
      return 'Ophalen lukte nu niet. Ik probeer het straks vanzelf opnieuw.';
    } finally {
      busy.current = false;
    }
  }, [setState]);

  useEffect(() => registerSyncRunner(pull), [pull]);

  useEffect(() => {
    if (!enabled) return;
    pull();
    const timer = setInterval(() => { if (document.visibilityState === 'visible') pull(); }, INTERVAL_MS);
    const onVisible = () => { if (document.visibilityState === 'visible') pull(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, [enabled, pull]);
}
