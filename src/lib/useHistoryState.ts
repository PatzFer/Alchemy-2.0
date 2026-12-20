import { useEffect, useRef, useState } from 'react';

/**
 * Like useState, but each change is a step in the browser history, so the back
 * gesture returns to the previous section (e.g. from Cyclus back to Privé) instead
 * of leaving the whole world.
 */
export function useHistoryState<T extends string>(key: string, initial: T): [T, (value: T) => void] {
  const read = (state: any): T | undefined => state?.sub?.[key];
  const [value, setValue] = useState<T>(() => (typeof window !== 'undefined' && read(window.history.state)) || initial);
  const initialRef = useRef(initial);
  initialRef.current = initial;
  const valueRef = useRef(value);
  valueRef.current = value;

  useEffect(() => {
    const onPop = (event: PopStateEvent) => setValue(read(event.state) || initialRef.current);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [key]);

  const update = (next: T) => {
    if (next === valueRef.current) return;
    setValue(next);
    const state = window.history.state || {};
    window.history.pushState({ ...state, sub: { ...(state.sub || {}), [key]: next } }, '');
  };
  return [value, update];
}
