import type { ProjectIdeaItem } from '../types';

/** Korte ideeënlijst per project: bewaren, later kiezen wat eerst. */
const norm = (t: string) => t.toLowerCase().replace(/\s+/g, ' ').trim();

export function addIdeaItems(list: ProjectIdeaItem[] | undefined, texts: string[], now = new Date()): ProjectIdeaItem[] {
  const out = [...(list || [])];
  const seen = new Set(out.map((i) => norm(i.text)));
  texts.forEach((raw, idx) => {
    const text = String(raw || '').replace(/\*\*/g, '').trim().slice(0, 300);
    if (!text || seen.has(norm(text))) return;
    seen.add(norm(text));
    out.push({ id: `pi-${now.getTime().toString(36)}-${idx}-${Math.random().toString(36).slice(2, 6)}`, text, addedAt: now.toISOString().slice(0, 10), status: 'open' });
  });
  return out;
}

export function toggleChosen(list: ProjectIdeaItem[] | undefined, id: string): ProjectIdeaItem[] {
  return (list || []).map((i) => (i.id === id ? { ...i, status: i.status === 'chosen' ? 'open' : 'chosen' } : i));
}

export function removeIdeaItem(list: ProjectIdeaItem[] | undefined, id: string): ProjectIdeaItem[] {
  return (list || []).filter((i) => i.id !== id);
}

/** Gekozen ideeën bovenaan, verder in volgorde van toevoegen. */
export function sortedIdeaItems(list: ProjectIdeaItem[] | undefined): ProjectIdeaItem[] {
  return [...(list || [])].sort((a, b) => (a.status === 'chosen' ? 0 : 1) - (b.status === 'chosen' ? 0 : 1));
}
