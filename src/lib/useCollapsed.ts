import { useState } from 'react';

/** Open/dicht van een blok, onthouden op dit toestel. */
export function useCollapsed(key: string, startOpen = true): [boolean, () => void] {
  const storageKey = `alchemy_open_${key}`;
  const [open, setOpen] = useState(() => {
    try { const v = localStorage.getItem(storageKey); return v === null ? startOpen : v === '1'; } catch { return startOpen; }
  });
  const toggle = () => setOpen((o) => { try { localStorage.setItem(storageKey, o ? '0' : '1'); } catch { /* fine */ } return !o; });
  return [open, toggle];
}
