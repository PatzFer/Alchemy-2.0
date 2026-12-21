/** De kledingcheck die op de achtergrond doorloopt (één tegelijk). */
import { useEffect, useState } from 'react';
import type { GarmentEvaluation } from '../types';
import { createJobStore, type CheckJob } from './backgroundCheck';

export const garmentJob = createJobStore<GarmentEvaluation>();

export function useGarmentJob(): CheckJob<GarmentEvaluation> | null {
  const [job, setJob] = useState(garmentJob.get());
  useEffect(() => garmentJob.subscribe(setJob), []);
  return job;
}

/** Spring naar een plek in Privé, ook als dat scherm al open staat. */
export function gotoPrivate(sub: { prive?: string; styling?: string; wellbeing?: string }) {
  const st = window.history.state || {};
  window.history.replaceState({ ...st, sub: { ...(st.sub || {}), ...sub } }, '');
  window.dispatchEvent(new CustomEvent('alchemy-goto', { detail: sub }));
}
