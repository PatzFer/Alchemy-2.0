import React, { useState } from 'react';
import { ChevronDown, Heart, HelpCircle, Shirt, Trash2 } from 'lucide-react';
import type { PersonalStyleState } from '../../types';
import { cleanupQueue, removeFromWardrobe, setDecision, setOutWhere, wardrobePieces, wornText, type WardrobePiece } from '../../lib/wardrobe';
import { useCollapsed } from '../../lib/useCollapsed';

interface Props {
  personalStyle: PersonalStyleState;
  onUpdateStyle: (style: PersonalStyleState) => void;
  today: string;
  onAskJarvis?: (prompt: string) => void;
}

const QUESTIONS = [
  'Zou je dit vandaag opnieuw kopen?',
  'Voel je je er goed in, of trek je het "omdat het er hangt"?',
  'Past het nog bij wie je nu bent?',
  'Als het morgen weg was, zou je het missen?',
  'Draag je het, of bewaar je het "voor ooit"?',
];

const Thumb: React.FC<{ p: WardrobePiece; big?: boolean }> = ({ p, big }) =>
  p.imageUrl
    ? <img src={p.imageUrl} alt="" className={big ? 'h-52 w-40 rounded-2xl object-cover' : 'h-14 w-12 rounded-lg object-cover'} />
    : <div className={`flex items-center justify-center bg-[var(--surface-2)] ${big ? 'h-52 w-40 rounded-2xl' : 'h-14 w-12 rounded-lg'}`}><Shirt className="h-6 w-6 text-[var(--text-muted)]" /></div>;

export const WardrobeCleanup: React.FC<Props> = ({ personalStyle, onUpdateStyle, today, onAskJarvis }) => {
  const [open, toggle] = useCollapsed('wardrobe_cleanup', false);
  const [skipped, setSkipped] = useState<string[]>([]);
  const pieces = wardrobePieces(personalStyle);
  const queue = cleanupQueue(pieces, today).filter((p) => !skipped.includes(p.id));
  const current = queue[0];
  const doubts = pieces.filter((p) => p.decision === 'doubt');
  const outs = pieces.filter((p) => p.decision === 'out');
  const decide = (id: string, d: 'keep' | 'doubt' | 'out') => onUpdateStyle(setDecision(personalStyle, id, d, today));
  const q = current ? QUESTIONS[(current.id.length + pieces.indexOf(current)) % QUESTIONS.length] : '';

  return (
    <section id="wardrobe-cleanup" className={`space-y-3 rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 ${open ? '' : 'is-collapsed'}`}>
      <button type="button" id="cleanup-toggle" onClick={toggle} aria-expanded={open} className="flex w-full items-center justify-between gap-2 text-left">
        <span>
          <span className="block font-serif text-lg text-[var(--text-primary)]">Kast opruimen</span>
          <span className="block text-xs text-[var(--text-secondary)]">
            {queue.length ? `Nog ${queue.length} ${queue.length === 1 ? 'stuk' : 'stukken'} te bekijken` : 'Alles bekeken'}
            {doubts.length ? ` · ${doubts.length} twijfel` : ''}{outs.length ? ` · ${outs.length} mag weg` : ''}
          </span>
        </span>
        <ChevronDown className={`h-4 w-4 text-[var(--text-muted)] transition ${open ? 'rotate-180' : ''}`} />
      </button>

      <div className="space-y-4">
        {current ? (
          <div id="cleanup-card" className="flex flex-col items-center gap-3 rounded-2xl bg-[var(--surface-2)] p-4 text-center sm:flex-row sm:items-start sm:text-left">
            <Thumb p={current} big />
            <div className="min-w-0 flex-1 space-y-2">
              <p className="font-serif text-lg text-[var(--text-primary)]">{current.name}</p>
              <p className="text-xs text-[var(--text-secondary)]">{wornText(current, today)}{current.season && current.season !== 'hele jaar' ? ` · ${current.season}stuk` : ''}{current.decision === 'doubt' ? ' · stond in je twijfelmand' : ''}</p>
              {current.note && <p className="text-xs italic text-[var(--text-secondary)]">{current.note}</p>}
              <p className="text-sm text-[var(--text-primary)]">{q}</p>
              <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
                <button type="button" id="cleanup-keep" onClick={() => decide(current.id, 'keep')} className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--text-primary)] px-3 py-2 text-xs font-semibold text-[var(--surface-1)]"><Heart className="h-3.5 w-3.5" /> Houden</button>
                <button type="button" id="cleanup-doubt" onClick={() => decide(current.id, 'doubt')} className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] px-3 py-2 text-xs text-[var(--text-primary)]"><HelpCircle className="h-3.5 w-3.5" /> Twijfel</button>
                <button type="button" id="cleanup-out" onClick={() => decide(current.id, 'out')} className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] px-3 py-2 text-xs text-[var(--text-primary)]"><Trash2 className="h-3.5 w-3.5" /> Mag weg</button>
                <button type="button" onClick={() => setSkipped((s) => [...s, current.id])} className="px-2 py-2 text-xs text-[var(--text-secondary)] underline">Later</button>
              </div>
            </div>
          </div>
        ) : (
          <p className="rounded-2xl bg-[var(--surface-2)] p-4 text-xs text-[var(--text-secondary)]">
            {pieces.length ? 'Klaar voor nu. Twijfelstukken komen over drie maanden terug, de rest over een jaar.' : 'Nog niets in je kast om op te ruimen.'}
          </p>
        )}

        {doubts.length > 0 && (
          <div id="cleanup-doubts" className="space-y-2">
            <p className="text-xs font-semibold text-[var(--text-primary)]">Twijfelmand · {doubts.length}</p>
            <p className="text-[11px] text-[var(--text-secondary)]">Jarvis stopt deze stukken graag in je outfits. Draag je ze en voelt het goed? Dan weet je het. Trek je het nooit aan? Ook een antwoord.</p>
            <div className="flex flex-wrap gap-2">{doubts.map((p) => <div key={p.id} className="w-14 text-center"><Thumb p={p} /><p className="mt-0.5 line-clamp-2 text-[10px] text-[var(--text-secondary)]">{p.name}</p></div>)}</div>
            {onAskJarvis && (
              <button type="button" id="cleanup-ask-jarvis" className="text-xs text-[var(--accent-secondary)] underline"
                onClick={() => onAskJarvis(`Ik twijfel over deze stukken uit mijn kast: ${doubts.map((p) => `${p.name}${p.note ? ` (${p.note})` : ''}, ${wornText(p, today).toLowerCase()}`).join('; ')}. Help me kiezen: per stuk één eerlijke vraag of een creatief idee om het anders te dragen, en zeg wat jij zou doen. Kort en zoals een vriendin.`)}>
                Help me kiezen? Vraag het Jarvis
              </button>
            )}
          </div>
        )}

        {outs.length > 0 && (
          <div id="cleanup-outs" className="space-y-2">
            <p className="text-xs font-semibold text-[var(--text-primary)]">Mag weg · {outs.length}</p>
            {outs.map((p) => (
              <div key={p.id} className="cleanup-out-row flex items-center gap-3 rounded-2xl bg-[var(--surface-2)] p-2">
                <Thumb p={p} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs text-[var(--text-primary)]">{p.name}</p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {(['geven', 'verkopen'] as const).map((w) => (
                      <button key={w} type="button" onClick={() => onUpdateStyle(setOutWhere(personalStyle, p.id, w))}
                        className={`rounded-full border px-2.5 py-1 text-[11px] ${p.outWhere === w ? 'border-[var(--accent-secondary)] text-[var(--text-primary)]' : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'}`}>{w === 'geven' ? 'Weggeven' : 'Verkopen'}</button>
                    ))}
                    <button type="button" onClick={() => decide(p.id, 'keep')} className="px-1 text-[11px] text-[var(--text-secondary)] underline">toch houden</button>
                  </div>
                </div>
                <button type="button" className="cleanup-gone rounded-xl border border-[var(--border-strong)] px-2.5 py-1.5 text-[11px] text-[var(--text-primary)]"
                  onClick={() => { if (window.confirm(`"${p.name}" is de deur uit? Dan haal ik het uit je kast.`)) onUpdateStyle(removeFromWardrobe(personalStyle, p.id)); }}>Is weg</button>
              </div>
            ))}
            {outs.some((p) => p.outWhere === 'verkopen') && <p className="text-[11px] text-[var(--text-secondary)]">Tip: verkopen gaat vlot via Vinted of 2dehands. Een foto bij daglicht op een hanger doet wonderen.</p>}
          </div>
        )}
      </div>
    </section>
  );
};
