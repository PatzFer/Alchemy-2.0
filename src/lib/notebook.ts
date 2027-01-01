/** Kladblok: vrij schrijven (Privé). Losse stukjes kan je eruit lichten naar een andere plek. */
export type PickDestination = 'mariluna' | 'thought' | 'task' | 'task-mariluna' | 'style';

export interface NotebookPick { text: string; to: PickDestination; at: string }

export interface NotebookPage {
  id: string;
  text: string;
  createdAt: string;
  updatedAt: string;
  picks?: NotebookPick[];
}

export const DESTINATION_LABEL: Record<PickDestination, string> = {
  mariluna: 'Mariluna-idee',
  thought: 'Privé-gedachte',
  task: 'Taak (Privé)',
  'task-mariluna': 'Taak (Mariluna)',
  style: 'Stijl-notitie',
};

export function newPage(now: string): NotebookPage {
  return { id: `nb-${Date.parse(now).toString(36)}-${Math.random().toString(36).slice(2, 6)}`, text: '', createdAt: now, updatedAt: now };
}

/** Bewaar tekst; lege bladen zonder geschiedenis vallen weg. Nieuwste bovenaan. */
export function savePage(pages: NotebookPage[] | undefined, page: NotebookPage): NotebookPage[] {
  const rest = (pages || []).filter((p) => p.id !== page.id);
  const keep = page.text.trim() || (page.picks && page.picks.length);
  return (keep ? [page, ...rest] : rest).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 500);
}

export function addPick(page: NotebookPage, text: string, to: PickDestination, at: string): NotebookPage {
  return { ...page, picks: [...(page.picks || []), { text: text.trim().slice(0, 2000), to, at }] };
}

/** Eerste regel (of woorden) als titel. */
export function pageTitle(page: Pick<NotebookPage, 'text'>): string {
  const first = page.text.trim().split('\n')[0]?.trim() || '';
  return first ? (first.length > 50 ? `${first.slice(0, 50).trim()}…` : first) : 'Leeg blad';
}

/** Korte titel voor een idee of taak uit een stukje tekst. */
export function pickTitle(text: string): string {
  const clean = text.trim().replace(/\s+/g, ' ');
  const sentence = clean.split(/(?<=[.!?])\s/)[0] || clean;
  return sentence.length > 70 ? `${sentence.slice(0, 70).trim()}…` : sentence;
}
