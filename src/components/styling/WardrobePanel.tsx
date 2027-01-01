import React, { useRef, useState } from 'react';
import { Camera, Check, Loader2, Pencil, Plus, Shirt, Sparkles, Trash2 } from 'lucide-react';
import type { PersonalStyleState, WellbeingState } from '../../types';
import { WARDROBE_CATEGORIES, markWorn, piecesForAi, wornText, seasonNl, setPieceNote, styleSummary, wardrobePieces, type WardrobeCategory, type WardrobePiece } from '../../lib/wardrobe';
import { estimateRhythm } from '../../lib/bodyRhythm';
import { requestOutfit } from '../../lib/aiService';
import { resizeImageFile } from '../../lib/imageResize';
import { WardrobeCleanup } from './WardrobeCleanup';

interface Props {
  personalStyle: PersonalStyleState;
  onUpdateStyle: (style: PersonalStyleState) => void;
  wellbeing?: WellbeingState;
  today: string;
  onAskJarvis?: (prompt: string) => void;
}

const OCCASIONS = ['Thuis', 'Werk / afspraak', 'Mariluna-sessie', 'Boodschappen', 'Etentje', 'Uitgaan', 'Feest', 'Wandelen'];
const MOODS = ['Comfy', 'Rustig', 'Vrolijk', 'Krachtig', 'Zacht', 'Sexy', 'Speels'];
const chip = (on: boolean) => `rounded-full border px-3 py-1.5 text-xs ${on ? 'border-[var(--accent-secondary)] bg-[var(--surface-2)] text-[var(--text-primary)]' : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'}`;
const input = 'w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text-primary)]';

type Outfit = Awaited<ReturnType<typeof requestOutfit>>;

export const WardrobePanel: React.FC<Props> = ({ personalStyle, onUpdateStyle, wellbeing, today, onAskJarvis }) => {
  const pieces = wardrobePieces(personalStyle).filter((p) => p.decision !== 'out');
  const [occasion, setOccasion] = useState('Thuis');
  const [occasionText, setOccasionText] = useState('');
  const [mood, setMood] = useState('Comfy');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outfit, setOutfit] = useState<Outfit | null>(null);
  const [wornToday, setWornToday] = useState(false);
  const [adding, setAdding] = useState(false);
  const [filter, setFilter] = useState<string>('alles');

  const choose = async (avoid: string[] = []) => {
    setBusy(true); setError(null); setWornToday(false);
    try {
      const est = estimateRhythm(wellbeing?.bodyRhythm, today);
      setOutfit(await requestOutfit({
        pieces: piecesForAi(pieces), occasion: [occasion, occasionText.trim()].filter(Boolean).join(': '), mood, today, season: seasonNl(),
        bodyRhythm: est ? `waarschijnlijk ${est.phase.name.toLowerCase()} (dag ${est.day})` : undefined,
        style: styleSummary(personalStyle, wellbeing), avoidIds: avoid,
        styleNotes: (personalStyle.styleNotes || []).slice(0, 10).map((n) => n.text),
      }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Dat lukte niet.');
    } finally {
      setBusy(false);
    }
  };

  const byId = new Map(pieces.map((p) => [p.id, p]));
  const shown = filter === 'alles' ? pieces : pieces.filter((p) => p.category === filter);
  const usedCats = WARDROBE_CATEGORIES.filter((c) => pieces.some((p) => p.category === c.id));

  const removePiece = (p: WardrobePiece) => {
    if (!window.confirm(`"${p.name}" uit je kast halen?`)) return;
    if (p.source === 'own') onUpdateStyle({ ...personalStyle, wardrobe: (personalStyle.wardrobe || []).filter((w) => w.id !== p.id) });
    else onUpdateStyle({ ...personalStyle, evaluations: (personalStyle.evaluations || []).map((e) => (e.id === p.id ? { ...e, wardrobeStatus: 'none' } : e)) });
  };
  const editNote = (p: WardrobePiece) => {
    const next = window.prompt(`Notitie bij "${p.name}" (bv. "kort, leuk in je haar")`, p.note || '');
    if (next !== null) onUpdateStyle(setPieceNote(personalStyle, p.id, next));
  };

  return (
    <div className="space-y-6">
      <section id="outfit-picker" className="space-y-3 rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5">
        <div>
          <h3 className="flex items-center gap-2 font-serif text-lg text-[var(--text-primary)]"><Sparkles className="h-4 w-4 text-[var(--accent-secondary)]" /> Wat doe ik aan?</h3>
          <p className="text-xs text-[var(--text-secondary)]">Zeg waar je naartoe gaat en hoe je je voelt. Jarvis kiest één outfit uit je eigen kast.</p>
        </div>
        <div className="flex flex-wrap gap-1.5">{OCCASIONS.map((o) => <button key={o} type="button" className={chip(occasion === o)} onClick={() => setOccasion(o)}>{o}</button>)}</div>
        <input id="outfit-occasion" value={occasionText} onChange={(e) => setOccasionText(e.target.value)} placeholder="Iets specifieker? bv. verjaardag van mijn zus, buiten" className={input} />
        <div className="flex flex-wrap items-center gap-1.5"><span className="text-xs text-[var(--text-secondary)]">Ik voel me</span>{MOODS.map((m) => <button key={m} type="button" className={chip(mood === m)} onClick={() => setMood(m)}>{m}</button>)}</div>
        <button type="button" id="outfit-go" disabled={busy || pieces.length < 2} onClick={() => choose()}
          className="inline-flex items-center gap-2 rounded-2xl bg-[var(--accent-secondary)] px-4 py-2.5 text-sm font-semibold text-[#1E1B1F] disabled:opacity-50">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} {busy ? 'Jarvis zoekt in je kast…' : 'Kies mijn outfit'}
        </button>
        {pieces.length < 2 && <p className="text-xs text-[var(--text-secondary)]">Zet eerst minstens twee stukken in je kast (hieronder, of via "heb ik" bij Past dit bij mij?).</p>}
        {error && <p className="text-xs text-[#C97A8A]">{error}</p>}

        {outfit && (
          <div id="outfit-result" className="space-y-3 rounded-2xl bg-[var(--surface-2)] p-4">
            <p className="font-serif text-lg text-[var(--text-primary)]">{outfit.title}</p>
            {outfit.weather && <p className="text-[11px] text-[var(--text-secondary)]">{outfit.weather}</p>}
            <div className="flex flex-wrap gap-2">
              {outfit.pieceIds.map((id) => byId.get(id)).filter(Boolean).map((p) => (
                <div key={p!.id} className="w-24 text-center">
                  {p!.imageUrl ? <img src={p!.imageUrl} alt="" className="h-28 w-24 rounded-xl object-cover" /> : <div className="flex h-28 w-24 items-center justify-center rounded-xl bg-[var(--surface-1)]"><Shirt className="h-6 w-6 text-[var(--text-muted)]" /></div>}
                  <p className="mt-1 line-clamp-2 text-[11px] text-[var(--text-secondary)]">{p!.name}</p>
                </div>
              ))}
            </div>
            {outfit.why && <p className="text-sm text-[var(--text-primary)]">{outfit.why}</p>}
            {outfit.howToWear.length > 0 && <ul className="list-disc space-y-0.5 pl-5 text-xs text-[var(--text-secondary)]">{outfit.howToWear.map((t) => <li key={t}>{t}</li>)}</ul>}
            {outfit.extra && <p className="text-xs italic text-[var(--text-secondary)]">{outfit.extra}</p>}
            <div className="flex flex-wrap gap-2">
              <button type="button" id="outfit-wear" disabled={wornToday} onClick={() => { onUpdateStyle(markWorn(personalStyle, outfit.pieceIds, today)); setWornToday(true); }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--text-primary)] px-3 py-2 text-xs font-semibold text-[var(--surface-1)] disabled:opacity-60">
                <Check className="h-3.5 w-3.5" /> {wornToday ? 'Genoteerd voor vandaag' : 'Dit draag ik vandaag'}
              </button>
              <button type="button" id="outfit-again" disabled={busy} onClick={() => choose(outfit.pieceIds)} className="rounded-xl border border-[var(--border-strong)] px-3 py-2 text-xs text-[var(--text-primary)]">Ander voorstel</button>
            </div>
          </div>
        )}
      </section>

      {(personalStyle.styleNotes || []).length > 0 && (
        <section id="style-notes" className="space-y-2 rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5">
          <h3 className="font-serif text-lg text-[var(--text-primary)]">Je stijl-notities</h3>
          <p className="text-xs text-[var(--text-secondary)]">Uit je kladblok. Jarvis houdt er rekening mee bij je outfits.</p>
          {(personalStyle.styleNotes || []).map((n) => (
            <div key={n.id} className="flex items-start gap-2 text-xs text-[var(--text-primary)]">
              <span className="flex-1">{n.text}</span>
              <button type="button" aria-label="Notitie weg" className="text-[var(--text-muted)]" onClick={() => onUpdateStyle({ ...personalStyle, styleNotes: (personalStyle.styleNotes || []).filter((x) => x.id !== n.id) })}><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
          ))}
        </section>
      )}

      <WardrobeCleanup personalStyle={personalStyle} onUpdateStyle={onUpdateStyle} today={today} onAskJarvis={onAskJarvis} />

      <section id="wardrobe" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-serif text-lg text-[var(--text-primary)]">Mijn kast <span className="text-xs font-sans text-[var(--text-secondary)]">· {pieces.length}</span></h3>
          {!adding && <button type="button" id="wardrobe-add-open" onClick={() => setAdding(true)} className="inline-flex items-center gap-1 text-xs text-[var(--accent-secondary)] underline"><Plus className="h-3 w-3" /> Iets toevoegen</button>}
        </div>
        {adding && <AddPiece onCancel={() => setAdding(false)} onAdd={(item) => { onUpdateStyle({ ...personalStyle, wardrobe: [item, ...(personalStyle.wardrobe || [])] }); setAdding(false); }} today={today} />}
        {usedCats.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            <button type="button" className={chip(filter === 'alles')} onClick={() => setFilter('alles')}>Alles</button>
            {usedCats.map((c) => <button key={c.id} type="button" className={chip(filter === c.id)} onClick={() => setFilter(c.id)}>{c.label}</button>)}
          </div>
        )}
        {pieces.length > 0 && seasonNl() === 'winter' && pieces.filter((p) => p.season === 'winter').length < 3 && (
          <p className="text-xs text-[var(--text-secondary)]">Tip: zet ook je winterstukken erin (truien, warme broeken, jas, laarzen, panty's). Dan kan Jarvis warme outfits maken.</p>
        )}
        {pieces.length === 0 && !adding && <p className="text-xs text-[var(--text-secondary)]">Nog leeg. Tik op "Iets toevoegen", of tik op "heb ik" bij een check in Past dit bij mij?.</p>}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {shown.map((p) => (
            <div key={p.id} className="wardrobe-piece overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)]">
              {p.imageUrl ? <img src={p.imageUrl} alt="" className="h-36 w-full object-cover" /> : <div className="flex h-36 items-center justify-center bg-[var(--surface-2)]"><Shirt className="h-8 w-8 text-[var(--text-muted)]" /></div>}
              <div className="space-y-1 p-2.5">
                <p className="line-clamp-2 text-xs text-[var(--text-primary)]">{p.name}</p>
                {p.note && <p className="text-[11px] italic text-[var(--text-secondary)]">{p.note}</p>}
                <p className="text-[10px] text-[var(--text-muted)]">{wornText(p, today)}</p>
                <div className="flex items-center justify-end gap-2 text-[var(--text-muted)]">
                  {!p.worn.includes(today) && <button type="button" className="piece-worn mr-auto text-[10px] text-[var(--accent-secondary)] underline" onClick={() => onUpdateStyle(markWorn(personalStyle, [p.id], today))}>vandaag gedragen</button>}
                  <button type="button" aria-label="Notitie" className="piece-note" onClick={() => editNote(p)}><Pencil className="h-3.5 w-3.5" /></button>
                  <button type="button" aria-label="Uit kast" onClick={() => removePiece(p)}><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};

const AddPiece: React.FC<{ onAdd: (item: NonNullable<PersonalStyleState['wardrobe']>[number]) => void; onCancel: () => void; today: string }> = ({ onAdd, onCancel, today }) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [img, setImg] = useState<string | undefined>();
  const [name, setName] = useState('');
  const [category, setCategory] = useState<WardrobeCategory>('top');
  const [colour, setColour] = useState('');
  const [note, setNote] = useState('');
  const [season, setSeason] = useState<'winter' | 'zomer' | 'tussenseizoen' | 'hele jaar'>('hele jaar');
  return (
    <div id="wardrobe-add" className="space-y-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4">
      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setImg(await resizeImageFile(f, 220, 0.7)); }} />
      <button type="button" onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-strong)] px-3 py-2 text-xs text-[var(--text-primary)]">
        {img ? <img src={img} alt="" className="h-10 w-10 rounded-lg object-cover" /> : <Camera className="h-4 w-4" />} {img ? 'Andere foto' : 'Foto (mag ook zonder)'}
      </button>
      <input id="piece-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Naam, bv. korte zijden sjaal" className={input} />
      <div className="flex flex-wrap gap-1.5">{WARDROBE_CATEGORIES.map((c) => <button key={c.id} type="button" className={chip(category === c.id)} onClick={() => setCategory(c.id)}>{c.label}</button>)}</div>
      <div className="flex flex-wrap items-center gap-1.5"><span className="text-xs text-[var(--text-secondary)]">Draag ik in</span>{(['winter', 'tussenseizoen', 'zomer', 'hele jaar'] as const).map((x) => <button key={x} type="button" className={chip(season === x)} onClick={() => setSeason(x)}>{x}</button>)}</div>
      <input value={colour} onChange={(e) => setColour(e.target.value)} placeholder="Kleur (mag leeg)" className={input} />
      <input id="piece-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder='Notitie voor Jarvis, bv. "kort, leuk in je haar"' className={input} />
      <div className="flex gap-2">
        <button type="button" id="piece-save" disabled={!name.trim()} onClick={() => onAdd({ id: `w-${Date.now().toString(36)}`, name: name.trim().slice(0, 80), category, colour: colour.trim() || undefined, note: note.trim() || undefined, imageUrl: img, season, addedAt: today })}
          className="rounded-xl bg-[var(--accent-secondary)] px-3 py-2 text-xs font-semibold text-[#1E1B1F] disabled:opacity-50">In mijn kast</button>
        <button type="button" onClick={onCancel} className="px-3 py-2 text-xs text-[var(--text-secondary)]">Annuleren</button>
      </div>
    </div>
  );
};
