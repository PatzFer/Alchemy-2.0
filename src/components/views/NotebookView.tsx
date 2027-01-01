import React, { useEffect, useRef, useState } from 'react';
import { Check, Loader2, PenLine, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { requestNotebookScan } from '../../lib/aiService';
import type { Idea, PersonalStyleState, Task } from '../../types';
import { DESTINATION_LABEL, addPick, newPage, pageTitle, pickTitle, savePage, type NotebookPage, type PickDestination } from '../../lib/notebook';
import { localDateKey } from '../meals/FoodDayPanel';
import { formatDateNl } from '../../lib/styleGuide';

interface Props {
  pages: NotebookPage[];
  onUpdatePages: (pages: NotebookPage[]) => void;
  onSaveIdea?: (idea: Partial<Idea>) => void;
  onSaveTask?: (task: Partial<Task>) => void;
  personalStyle: PersonalStyleState;
  onUpdateStyle: (style: PersonalStyleState) => void;
}

const DEST: { id: PickDestination; dot: string }[] = [
  { id: 'mariluna', dot: '#9B7BB8' },
  { id: 'thought', dot: '#7FA88F' },
  { id: 'task', dot: '#7FA88F' },
  { id: 'task-mariluna', dot: '#9B7BB8' },
  { id: 'style', dot: '#CF9A94' },
];

export const NotebookView: React.FC<Props> = ({ pages, onUpdatePages, onSaveIdea, onSaveTask, personalStyle, onUpdateStyle }) => {
  const [page, setPage] = useState<NotebookPage>(() => pages[0] && Date.now() - Date.parse(pages[0].updatedAt) < 6 * 3600000 ? pages[0] : newPage(new Date().toISOString()));
  const [sel, setSel] = useState<{ start: number; end: number }>({ start: 0, end: 0 });
  const [picking, setPicking] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [tipOpen, setTipOpen] = useState(() => localStorage.getItem('alchemy_pen_tip') !== 'dicht');
  const ref = useRef<HTMLTextAreaElement>(null);
  const latest = useRef(pages);
  latest.current = pages;

  useEffect(() => { ref.current?.focus(); }, [page.id]);

  const write = (next: NotebookPage) => { setPage(next); onUpdatePages(savePage(latest.current, next)); };
  const selected = page.text.slice(sel.start, sel.end).trim();
  const chunk = selected || page.text.trim();

  const [scan, setScan] = useState<{ text: string; to: PickDestination; why?: string }[] | null>(null);
  const [scanBusy, setScanBusy] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  useEffect(() => { setScan(null); setScanError(null); }, [page.id]);
  const runScan = async () => {
    setScanBusy(true); setScanError(null);
    try { setScan(await requestNotebookScan(page.text, (page.picks || []).map((p) => p.text))); }
    catch (e) { setScanError(e instanceof Error ? e.message : 'Dat lukte niet.'); }
    finally { setScanBusy(false); }
  };

  const send = (to: PickDestination, given?: string) => {
    const text = (given ?? chunk).trim();
    if (!text) return;
    const today = localDateKey();
    const title = pickTitle(text);
    if (to === 'mariluna' || to === 'thought') {
      onSaveIdea?.({ id: `idea-${Date.now()}`, title, content: text, realm: to === 'mariluna' ? 'mariluna' : 'personal', category: to === 'mariluna' ? 'creative' : 'reflection', status: 'new', tags: ['kladblok'], createdAt: today, lastRevisitedAt: today });
    } else if (to === 'task' || to === 'task-mariluna') {
      onSaveTask?.({ id: `t-nb-${Date.now()}`, title, description: text === title ? '' : text, realm: to === 'task' ? 'personal' : 'mariluna', category: 'admin', priority: 'medium', dueDate: today, estimatedDuration: 30, recurring: 'none', status: 'todo', subtasks: [], createdAt: new Date().toISOString() });
    } else {
      onUpdateStyle({ ...personalStyle, styleNotes: [{ id: `sn-${Date.now()}`, text: text.slice(0, 400), date: today }, ...(personalStyle.styleNotes || [])].slice(0, 60) });
    }
    const next = addPick({ ...page, updatedAt: new Date().toISOString() }, text, to, new Date().toISOString());
    write(next);
    if (given) setScan((items) => (items || []).filter((i) => i.text !== given));
    setPicking(false);
    setDone(`✓ Naar ${DESTINATION_LABEL[to]}: "${title}"`);
    setTimeout(() => setDone(null), 4000);
  };

  const others = pages.filter((p) => p.id !== page.id);

  return (
    <div className="space-y-4" id="notebook">
      {tipOpen && (
        <div className="flex items-start gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4 text-xs text-[var(--text-secondary)]">
          <PenLine className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-secondary)]" />
          <div className="space-y-1">
            <p className="font-semibold text-[var(--text-primary)]">Schrijven met je pen</p>
            <p><b>Samsung (S Pen):</b> schrijf gewoon met je pen in het vak, je telefoon maakt er zelf getypte tekst van. Lukt dat niet? Zet het aan bij Instellingen › Geavanceerde functies › S Pen › "S Pen naar tekst".</p>
            <p><b>Xiaomi-tablet:</b> tik in het vak en kies in je toetsenbord het pen- of handschrift-icoon. Met Gboard zet je dat aan bij Gboard-instellingen › Talen › Nederlands › Handschrift.</p>
            <p>Dat gebeurt allemaal op je toestel zelf: gratis en zonder internet.</p>
          </div>
          <button type="button" aria-label="Tip sluiten" onClick={() => { localStorage.setItem('alchemy_pen_tip', 'dicht'); setTipOpen(false); }}><X className="h-4 w-4" /></button>
        </div>
      )}

      <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4">
        <div className="mb-2 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
          <span>{page.text.trim() ? `Bewaard · ${formatDateNl(page.createdAt.slice(0, 10))}` : 'Nieuw blad'}</span>
          <button type="button" id="notebook-new" onClick={() => { setPage(newPage(new Date().toISOString())); setSel({ start: 0, end: 0 }); }} className="inline-flex items-center gap-1 text-[var(--accent-secondary)] underline"><Plus className="h-3 w-3" /> Nieuw blad</button>
        </div>
        <textarea
          id="notebook-text"
          ref={ref}
          lang="nl"
          spellCheck
          value={page.text}
          onChange={(e) => write({ ...page, text: e.target.value, updatedAt: new Date().toISOString() })}
          onSelect={(e) => { const t = e.currentTarget; setSel({ start: t.selectionStart, end: t.selectionEnd }); }}
          placeholder="Schrijf maar. Alles mag hier: een gedachte, een idee, een lijstje, gezaag…"
          className="min-h-[55vh] w-full resize-y bg-transparent font-serif text-lg leading-relaxed text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
        />
      </div>

      <div className="sticky bottom-24 z-40 mx-auto flex w-full max-w-md flex-col items-center space-y-2 lg:bottom-6">
        {done && <p className="w-full rounded-2xl bg-[var(--surface-raised)] px-4 py-2 text-xs text-[var(--text-primary)] shadow-lg">{done}</p>}
        {picking ? (
          <div id="notebook-dest" className="w-full space-y-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-raised)] p-3 shadow-xl">
            <p className="text-xs text-[var(--text-secondary)]">{selected ? 'Waar gaat dit stukje naartoe?' : 'Niets geselecteerd: dan gaat het hele blad mee. Waarheen?'}</p>
            <p className="line-clamp-2 text-xs italic text-[var(--text-primary)]">"{chunk.slice(0, 160)}"</p>
            <div className="flex flex-wrap gap-1.5">
              {DEST.map((d) => (
                <button key={d.id} type="button" data-dest={d.id} onClick={() => send(d.id)} className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] px-3 py-1.5 text-xs text-[var(--text-primary)]">
                  <span className="h-2 w-2 rounded-full" style={{ background: d.dot }} />{DESTINATION_LABEL[d.id]}
                </button>
              ))}
              <button type="button" onClick={() => setPicking(false)} className="px-2 text-xs text-[var(--text-secondary)] underline">Annuleren</button>
            </div>
          </div>
        ) : (
          <button type="button" id="notebook-pick" disabled={!chunk} onMouseDown={(e) => e.preventDefault()} onClick={() => setPicking(true)}
            className="inline-flex items-center gap-2 rounded-2xl bg-[var(--accent-secondary)] px-4 py-2.5 text-sm font-semibold text-[#1E1B1F] shadow-lg disabled:opacity-40">
            <Sparkles className="h-4 w-4" /> {selected ? 'Dit is iets' : 'Dit is iets (hele blad)'}
          </button>
        )}
      </div>

      <div id="notebook-scan" className="space-y-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-[var(--text-secondary)]">Klaar met schrijven? Jarvis leest mee en stelt voor wat ergens anders hoort. Jij beslist.</p>
          <button type="button" id="notebook-scan-go" disabled={scanBusy || page.text.trim().length < 10} onClick={runScan}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] px-3 py-2 text-xs text-[var(--text-primary)] disabled:opacity-40">
            {scanBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 text-[var(--accent-secondary)]" />} {scanBusy ? 'Jarvis leest…' : 'Jarvis, wat zit erin?'}
          </button>
        </div>
        {scanError && <p className="text-xs text-[#C97A8A]">{scanError}</p>}
        {scan && scan.length === 0 && <p className="text-xs text-[var(--text-secondary)]">Niets wat ergens anders moet. Gewoon fijn dat je het opschreef.</p>}
        {scan && scan.map((it, i) => (
          <div key={it.text} className="scan-item space-y-1.5 rounded-xl bg-[var(--surface-2)] p-3">
            <p className="text-xs italic text-[var(--text-primary)]">"{it.text}"</p>
            {it.why && <p className="text-[11px] text-[var(--text-secondary)]">{it.why}</p>}
            <div className="flex flex-wrap items-center gap-1.5">
              {DEST.map((d) => (
                <button key={d.id} type="button" onClick={() => setScan((items) => (items || []).map((x, j) => (j === i ? { ...x, to: d.id } : x)))}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] ${it.to === d.id ? 'border-[var(--accent-secondary)] text-[var(--text-primary)]' : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'}`}>
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: d.dot }} />{DESTINATION_LABEL[d.id]}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <button type="button" className="scan-yes rounded-xl bg-[var(--text-primary)] px-3 py-1.5 text-xs font-semibold text-[var(--surface-1)]" onClick={() => send(it.to, it.text)}>Ja, naar {DESTINATION_LABEL[it.to]}</button>
              <button type="button" className="scan-no px-2 text-xs text-[var(--text-secondary)] underline" onClick={() => setScan((items) => (items || []).filter((_, j) => j !== i))}>Nee</button>
            </div>
          </div>
        ))}
        <p className="text-[10px] text-[var(--text-muted)]">Alleen als je op de knop tikt, leest Jarvis dit blad. Verder blijft je kladblok privé.</p>
      </div>

      {(page.picks || []).length > 0 && (
        <div className="space-y-1">
          <p className="text-xs font-semibold text-[var(--text-primary)]">Eruit gelicht</p>
          {page.picks!.map((p, i) => (
            <p key={i} className="flex items-start gap-2 text-xs text-[var(--text-secondary)]"><Check className="mt-0.5 h-3 w-3 shrink-0 text-[#7FA88F]" /><span><b className="font-medium text-[var(--text-primary)]">{DESTINATION_LABEL[p.to]}</b>: {pickTitle(p.text)}</span></p>
          ))}
        </div>
      )}

      {others.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[var(--text-primary)]">Eerdere bladen</p>
          {others.slice(0, 30).map((p) => (
            <div key={p.id} className="notebook-page flex items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] px-3 py-2">
              <button type="button" onClick={() => { setPage(p); setSel({ start: 0, end: 0 }); window.scrollTo({ top: 0 }); }} className="min-w-0 flex-1 text-left">
                <span className="block truncate text-sm text-[var(--text-primary)]">{pageTitle(p)}</span>
                <span className="block text-[10px] text-[var(--text-muted)]">{formatDateNl(p.updatedAt.slice(0, 10))}{p.picks?.length ? ` · ${p.picks.length} eruit gelicht` : ''}</span>
              </button>
              <button type="button" aria-label="Blad weggooien" className="text-[var(--text-muted)]" onClick={() => { if (window.confirm(`"${pageTitle(p)}" weggooien? Wat je eruit lichtte, blijft bewaard.`)) onUpdatePages(pages.filter((x) => x.id !== p.id)); }}><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
