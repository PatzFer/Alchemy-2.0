import React, { useEffect, useRef, useState } from 'react';
import { Camera, Loader2, Trash2, Sparkles, Heart, ShoppingBag, X } from 'lucide-react';
import type { FoundationPersonalStyling, GarmentEvaluation, PersonalStyleState } from '../../types';
import { requestStylingEvaluationPhoto } from '../../lib/aiService';
import { resizeImageFile } from '../../lib/imageResize';
import { garmentJob, useGarmentJob } from '../../lib/garmentCheckJob';
import { SHAPE_GUIDES, SILHOUETTES, formatDateNl, paletteForCheatSheet, type ResolvedShape } from '../../lib/styleGuide';

interface Props {
  personalStyle: PersonalStyleState;
  onUpdateStyle: (style: PersonalStyleState) => void;
  foundationStyling: FoundationPersonalStyling;
  shape: ResolvedShape;
  heightCm?: number;
  today: string;
}


const VERDICT_STYLE: Record<string, { label: string; cls: string }> = {
  JA: { label: 'Ja', cls: 'bg-emerald-900/50 text-emerald-200 border-emerald-700' },
  TWIJFEL: { label: 'Twijfel', cls: 'bg-amber-900/50 text-amber-200 border-amber-700' },
  NEE: { label: 'Nee', cls: 'bg-rose-900/50 text-rose-200 border-rose-700' },
};

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.trim().length > 0) : []);
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

export const GarmentCheckPanel: React.FC<Props> = ({ personalStyle, onUpdateStyle, foundationStyling, shape, heightCm, today }) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [thumb, setThumb] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GarmentEvaluation | null>(null);
  const saved = personalStyle.evaluations ?? [];
  // De check loopt buiten dit scherm door: weggaan en terugkomen mag.
  const job = useGarmentJob();
  const running = job && (job.status === 'busy' || job.status === 'waiting') ? job : null;
  const failed = job?.status === 'failed' ? job : null;
  useEffect(() => {
    if (job?.status === 'done' && job.result) {
      setResult(saved.find((e) => e.id === job.result!.id) ?? job.result);
      setPhoto(null);
      setThumb(null);
      setNote('');
    }
    if (job && (job.status === 'done' || job.status === 'failed')) garmentJob.markSeen();
  }, [job?.id, job?.status]);

  const onFile = async (file?: File) => {
    if (!file) return;
    setError(null);
    setResult(null);
    try {
      setPhoto(await resizeImageFile(file, 1024));
      setThumb(await resizeImageFile(file, 220, 0.7));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'De foto kon niet geladen worden.');
    }
  };

  const check = async (input = photo ? { photo, thumb: thumb ?? undefined, note: note.trim() || undefined } : null) => {
    if (!input) return;
    setError(null);
    setResult(null);
    const guide = SHAPE_GUIDES[shape.code];
    const palette = paletteForCheatSheet(personalStyle, foundationStyling.colourDNA?.primaryColors ?? [], foundationStyling.colourDNA?.colorsToAvoid ?? []);
    const profile = {
      heightCm: heightCm ?? Math.round((foundationStyling.heightMeters || 1.57) * 100),
      bodyShape: {
        name: guide.name,
        goal: guide.goal,
        worksWell: guide.good.map((id) => SILHOUETTES[id].name),
        lessGood: guide.lessGood.map((id) => SILHOUETTES[id].name),
        tips: guide.tips,
        confirmedByPatricia: shape.source === 'saved',
      },
      colours: {
        type: personalStyle.colourAnalysis?.season,
        undertone: personalStyle.colourAnalysis?.undertone,
        best: [...palette.best, ...palette.neutrals].map((c) => `${c.name} ${c.hex}`),
        avoid: [...palette.avoid.map((c) => `${c.name} ${c.hex}`), ...palette.avoidText],
      },
      style: {
        essence: foundationStyling.styleDNA?.essence,
        signature: foundationStyling.styleDNA?.signatureElements,
        notForHer: foundationStyling.styleDNA?.unfavorableElements,
      },
    };
    void garmentJob.start(input, async () => {
      const r = await requestStylingEvaluationPhoto(input.photo, profile, input.note);
      const evaluation: GarmentEvaluation = {
        id: `eval-${Date.now()}`,
        date: today,
        itemTitle: str(r.descriptiveTitle) || 'Kledingstuk',
        category: str(r.garmentType) || 'Kleding',
        imageUrl: input.thumb,
        verdict: r.verdict,
        verdictLabel: str(r.verdictLabel),
        shapeNote: str(r.shapeNote),
        colourNote: str(r.colourNote),
        lengthNote: str(r.lengthNote),
        unsure: str(r.unsure),
        whyReasons: strings(r.whyReasons),
        considerations: strings(r.considerations),
        combos: strings(r.combos),
        fitAdvice: str(r.fitAdvice),
        notes: input.note,
        styleMatchPercent: 0,
        silhouetteMatchPercent: 0,
        colourMatchPercent: 0,
        overallMatchPercent: 0,
        fitConfidencePercent: 0,
        verdictNl: str(r.verdictLabel),
        keyObservations: [],
        wardrobeStatus: 'none',
      };
      return evaluation;
    });
  };

  const setStatus = (id: string, wardrobeStatus: GarmentEvaluation['wardrobeStatus']) => {
    onUpdateStyle({ ...personalStyle, evaluations: saved.map((e) => (e.id === id ? { ...e, wardrobeStatus } : e)) });
    if (result?.id === id) setResult({ ...result, wardrobeStatus });
  };
  const remove = (id: string) => {
    onUpdateStyle({ ...personalStyle, evaluations: saved.filter((e) => e.id !== id) });
    if (result?.id === id) setResult(null);
  };
  const reset = () => {
    garmentJob.clear();
    setPhoto(null);
    setThumb(null);
    setNote('');
    setResult(null);
    setError(null);
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-4">
        <div>
          <h2 className="font-serif text-xl text-[var(--text-primary)]">Twijfel je over iets?</h2>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Zet er een foto of screenshot in (uit een webshop of in de paskamer). Jarvis kijkt naar de snit, kleur, lengte en je stijl, en zegt eerlijk ja, twijfel of nee.
          </p>
        </div>

        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }} />

        {running ? (
          <div id="garment-running" className="flex flex-col sm:flex-row gap-4 items-start">
            <img src={running.photo} alt="Je foto" className="w-40 max-h-56 object-contain rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-2)]" />
            <div className="flex-1 space-y-2">
              <p className="inline-flex items-center gap-2 text-sm text-[var(--text-primary)]"><Loader2 className="w-4 h-4 animate-spin" /> {running.status === 'waiting' ? 'Even wachten…' : 'Jarvis kijkt even…'}</p>
              {running.message && <p className="text-xs text-[var(--text-secondary)]">{running.message}</p>}
              {running.note && <p className="text-xs italic text-[var(--text-muted)]">"{running.note}"</p>}
              <p className="text-xs text-[var(--text-muted)]">Je mag gerust naar een ander scherm. Als het klaar is, staat het hier en krijg je een seintje.</p>
            </div>
          </div>
        ) : failed && !photo ? (
          <div id="garment-failed" className="flex flex-col sm:flex-row gap-4 items-start">
            <img src={failed.photo} alt="Je foto" className="w-40 max-h-56 object-contain rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-2)]" />
            <div className="flex-1 space-y-3">
              <p className="text-sm text-rose-300">{failed.message || 'Het lukte niet.'}</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => { const { photo: p, thumb: t, note: n } = failed; garmentJob.clear(); void check({ photo: p, thumb: t, note: n }); }}
                  className="px-4 py-2 rounded-xl bg-[var(--accent-primary)] text-white text-xs font-medium inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" /> Opnieuw proberen
                </button>
                <button type="button" onClick={reset} className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">Andere foto</button>
              </div>
            </div>
          </div>
        ) : !photo ? (
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="w-full rounded-2xl border-2 border-dashed border-[var(--border-subtle)] py-10 flex flex-col items-center gap-2 text-[var(--text-secondary)] hover:border-[var(--accent-secondary)] transition"
          >
            <Camera className="w-7 h-7 text-[var(--accent-secondary)]" />
            <span className="text-sm font-medium text-[var(--text-primary)]">{result ? 'Nog iets checken' : 'Kies een foto'}</span>
            <span className="text-[11px]">Een foto van het kledingstuk zelf werkt het best.</span>
          </button>
        ) : (
          <div className="flex flex-col sm:flex-row gap-4 items-start">
            <img src={photo} alt="Je foto" className="w-40 max-h-56 object-contain rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-2)]" />
            <div className="flex-1 w-full space-y-3">
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={2}
                placeholder="Iets erbij? Bv. 'voor een trouwfeest', 'stof is linnen', 'maat 36'"
                className="w-full rounded-xl bg-[var(--surface-2)] border border-[var(--border-subtle)] p-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => check()}
                  className="px-4 py-2 rounded-xl bg-[var(--accent-primary)] text-white text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" /> Past dit bij mij?
                </button>
                <button type="button" onClick={reset} className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
                  Andere foto
                </button>
              </div>
            </div>
          </div>
        )}
        {error && <p className="text-sm text-rose-300">{error}</p>}
        <p className="text-[10px] text-[var(--text-muted)]">
          De foto gaat alleen naar Gemini om te bekijken. Er wordt enkel een klein voorbeeldje bij je oordeel bewaard, in Privé.
        </p>
      </section>

      {result && <ResultCard evaluation={result} onStatus={setStatus} />}

      {saved.length > 0 && (
        <section className="space-y-3">
          <h3 className="font-serif text-lg text-[var(--text-primary)]">Eerder gecheckt</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {saved.map((e) => (
              <div key={e.id} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-3 flex gap-3">
                {e.imageUrl ? (
                  <img src={e.imageUrl} alt="" className="w-16 h-20 object-cover rounded-lg shrink-0" />
                ) : (
                  <div className="w-16 h-20 rounded-lg bg-[var(--surface-2)] shrink-0" />
                )}
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    {e.verdict && (
                      <span className={`text-[10px] px-2 py-0.5 rounded-full border ${VERDICT_STYLE[e.verdict].cls}`}>{VERDICT_STYLE[e.verdict].label}</span>
                    )}
                    <span className="text-[10px] text-[var(--text-muted)]">{formatDateNl(e.date)}</span>
                  </div>
                  <p className="text-sm text-[var(--text-primary)] truncate">{e.itemTitle}</p>
                  <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2">{e.verdictLabel || e.verdictNl}</p>
                  <div className="flex items-center gap-3 pt-1">
                    <button type="button" onClick={() => setResult(e)} className="text-[11px] text-[var(--accent-secondary)] underline">Bekijk</button>
                    {e.wardrobeStatus === 'owned' && <span className="text-[10px] text-emerald-300">In mijn kast</span>}
                    {e.wardrobeStatus === 'wishlist' && <span className="text-[10px] text-amber-200">Op verlanglijst</span>}
                    <button type="button" onClick={() => remove(e.id)} className="ml-auto text-[var(--text-muted)] hover:text-rose-300" aria-label="Verwijderen">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

const ResultCard: React.FC<{ evaluation: GarmentEvaluation; onStatus: (id: string, s: GarmentEvaluation['wardrobeStatus']) => void }> = ({ evaluation: e, onStatus }) => {
  const v = e.verdict ? VERDICT_STYLE[e.verdict] : null;
  const line = (label: string, text?: string) =>
    text ? (
      <p className="text-sm text-[var(--text-secondary)]">
        <span className="font-medium text-[var(--text-primary)]">{label}: </span>
        {text}
      </p>
    ) : null;
  return (
    <section className="rounded-2xl border border-[var(--accent-secondary)] bg-[var(--surface-1)] p-5 space-y-4">
      <div className="flex items-start gap-4">
        {e.imageUrl && <img src={e.imageUrl} alt="" className="w-20 h-24 object-cover rounded-lg shrink-0" />}
        <div className="space-y-1">
          {v && <span className={`inline-block text-xs px-3 py-1 rounded-full border font-medium ${v.cls}`}>{v.label}</span>}
          <h3 className="font-serif text-lg text-[var(--text-primary)]">{e.verdictLabel || e.verdictNl}</h3>
          <p className="text-xs text-[var(--text-muted)]">{e.itemTitle}</p>
        </div>
      </div>
      <div className="space-y-1.5">
        {line('Snit', e.shapeNote)}
        {line('Kleur', e.colourNote)}
        {line('Lengte', e.lengthNote)}
      </div>
      {(e.whyReasons?.length ?? 0) > 0 && (
        <div className="space-y-1">
          <p className="text-xs font-medium text-[var(--text-primary)]">Waarom</p>
          {e.whyReasons!.map((t) => <p key={t} className="text-sm text-[var(--text-secondary)]">✦ {t}</p>)}
        </div>
      )}
      {(e.considerations?.length ?? 0) > 0 && (
        <div className="space-y-1">
          <p className="text-xs font-medium text-[var(--text-primary)]">Let op</p>
          {e.considerations!.map((t) => <p key={t} className="text-sm text-[var(--text-secondary)]">• {t}</p>)}
        </div>
      )}
      {(e.combos?.length ?? 0) > 0 && (
        <div className="space-y-1">
          <p className="text-xs font-medium text-[var(--text-primary)]">Zo zou ik het dragen</p>
          {e.combos!.map((t) => <p key={t} className="text-sm text-[var(--text-secondary)]">→ {t}</p>)}
        </div>
      )}
      {line('In de paskamer', e.fitAdvice)}
      {e.unsure && <p className="text-[11px] text-[var(--text-muted)] italic">Niet goed te zien op de foto: {e.unsure}</p>}
      <div className="flex flex-wrap gap-2 pt-1">
        <button type="button" onClick={() => onStatus(e.id, 'owned')} className={`px-3 py-1.5 rounded-xl text-xs border inline-flex items-center gap-1 ${e.wardrobeStatus === 'owned' ? 'border-emerald-600 text-emerald-200' : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'}`}>
          <ShoppingBag className="w-3.5 h-3.5" /> Gekocht / heb ik
        </button>
        <button type="button" onClick={() => onStatus(e.id, 'wishlist')} className={`px-3 py-1.5 rounded-xl text-xs border inline-flex items-center gap-1 ${e.wardrobeStatus === 'wishlist' ? 'border-amber-500 text-amber-200' : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'}`}>
          <Heart className="w-3.5 h-3.5" /> Verlanglijst
        </button>
        <button type="button" onClick={() => onStatus(e.id, 'reconsider')} className={`px-3 py-1.5 rounded-xl text-xs border inline-flex items-center gap-1 ${e.wardrobeStatus === 'reconsider' ? 'border-rose-500 text-rose-200' : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'}`}>
          <X className="w-3.5 h-3.5" /> Laat maar
        </button>
      </div>
    </section>
  );
};
