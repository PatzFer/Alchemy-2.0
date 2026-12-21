import React, { useRef, useState } from 'react';
import { Camera, Loader2, Sparkles, Sun, Check } from 'lucide-react';
import type { PersonalStyleState } from '../../types';
import { requestColourCheck } from '../../lib/aiService';
import { resizeImageFile } from '../../lib/imageResize';
import {
  FACE_GUIDES,
  colourCheckDue,
  formatDateNl,
  isFaceShapeCode,
  parseColourAnalysis,
  type ColourAnalysis,
  type FaceShapeCode,
  type Swatch,
} from '../../lib/styleGuide';
import { FaceMap } from './StyleDrawings';

interface Props {
  personalStyle: PersonalStyleState;
  onUpdateStyle: (style: PersonalStyleState) => void;
  today: string;
  onDone: () => void;
}

const Swatches: React.FC<{ list: Swatch[] }> = ({ list }) => (
  <div className="flex flex-wrap gap-3">
    {list.map((s) => (
      <div key={s.name + s.hex} className="flex flex-col items-center gap-1 w-16">
        <div className="w-11 h-11 rounded-full border border-[var(--border-subtle)]" style={{ backgroundColor: s.hex }} />
        <span className="text-[10px] text-center text-[var(--text-secondary)] leading-tight">{s.name}</span>
      </div>
    ))}
  </div>
);

const UNDERTONE: Record<string, string> = { warm: 'warm (geelachtig/goudig)', koel: 'koel (roze/blauwig)', neutraal: 'neutraal (er tussenin)' };

export const ColourCheckPanel: React.FC<Props> = ({ personalStyle, onUpdateStyle, today, onDone }) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [hairNote, setHairNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [proposal, setProposal] = useState<{ analysis: ColourAnalysis; face?: FaceShapeCode; faceConfidence?: string } | null>(null);
  const current = personalStyle.colourAnalysis;
  const due = colourCheckDue(personalStyle, today);

  const onFile = async (file?: File) => {
    if (!file) return;
    setError(null);
    setProposal(null);
    try {
      setPhoto(await resizeImageFile(file, 1024, 0.9));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'De foto kon niet geladen worden.');
    }
  };

  const run = async () => {
    if (!photo) return;
    setBusy(true);
    setError(null);
    try {
      const raw = await requestColourCheck(photo, hairNote.trim() || undefined);
      const analysis = parseColourAnalysis(raw, today);
      if (!analysis) throw new Error('Jarvis kon geen duidelijke kleuren afleiden uit deze foto. Probeer een foto bij daglicht.');
      setProposal({
        analysis,
        face: isFaceShapeCode(raw.faceShape) ? raw.faceShape : undefined,
        faceConfidence: typeof raw.faceShapeConfidence === 'string' ? raw.faceShapeConfidence : undefined,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'De kleurencheck lukte niet.');
    } finally {
      setBusy(false);
    }
  };

  const accept = (useFace: boolean) => {
    if (!proposal) return;
    onUpdateStyle({
      ...personalStyle,
      colourAnalysis: proposal.analysis,
      ...(useFace && proposal.face ? { faceShape: proposal.face, faceShapeSource: 'ai' as const } : {}),
    });
    setPhoto(null);
    setProposal(null);
    onDone();
  };

  const selfChosenFace = personalStyle.faceShapeSource === 'self' ? personalStyle.faceShape : undefined;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-4">
        <div>
          <h2 className="font-serif text-xl text-[var(--text-primary)]">Kleurencheck</h2>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            {current
              ? `Je laatste check was op ${formatDateNl(current.date)} (${current.season}). ${due ? 'Tijd voor een nieuwe, je huid en haar veranderen soms met de seizoenen.' : 'Een nieuwe check is pas over een tijdje nodig, of als je haarkleur verandert.'}`
              : 'Jarvis kijkt naar je huid, ogen en haar en schat welke kleuren je het mooist staan. Hij schat ook je gezichtsvorm voor de schmink-tips.'}
          </p>
        </div>

        <div className="rounded-xl bg-[var(--surface-2)] p-4 space-y-1.5">
          <p className="text-xs font-medium text-[var(--text-primary)] flex items-center gap-1.5">
            <Sun className="w-3.5 h-3.5 text-[var(--accent-secondary)]" /> Zo maak je een goede selfie
          </p>
          {[
            'Bij daglicht, met je gezicht naar een raam. Geen lamp, geen flits.',
            'Zonder filter en het liefst zonder (of met weinig) make-up.',
            'Haar los of naar achter, zodat je gezicht en haarlijn zichtbaar zijn.',
            'Een witte of grijze muur achter je, en een effen top.',
          ].map((t) => (
            <p key={t} className="text-xs text-[var(--text-secondary)]">✦ {t}</p>
          ))}
        </div>

        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }} />

        {!photo ? (
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="w-full rounded-2xl border-2 border-dashed border-[var(--border-subtle)] py-10 flex flex-col items-center gap-2 text-[var(--text-secondary)] hover:border-[var(--accent-secondary)] transition"
          >
            <Camera className="w-7 h-7 text-[var(--accent-secondary)]" />
            <span className="text-sm font-medium text-[var(--text-primary)]">Kies een selfie</span>
          </button>
        ) : (
          <div className="flex flex-col sm:flex-row gap-4 items-start">
            <img src={photo} alt="Je selfie" className="w-36 max-h-52 object-cover rounded-xl border border-[var(--border-subtle)]" />
            <div className="flex-1 w-full space-y-3">
              <input
                value={hairNote}
                onChange={(e) => setHairNote(e.target.value)}
                placeholder="Haar geverfd? Bv. 'van nature donkerbruin, nu met highlights'"
                className="w-full rounded-xl bg-[var(--surface-2)] border border-[var(--border-subtle)] p-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={run} disabled={busy} className="px-4 py-2 rounded-xl bg-[var(--accent-primary)] text-white text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-60">
                  {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  {busy ? 'Jarvis kijkt even…' : 'Check mijn kleuren'}
                </button>
                <button type="button" onClick={() => { setPhoto(null); setProposal(null); }} className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
                  Andere foto
                </button>
              </div>
            </div>
          </div>
        )}
        {error && <p className="text-sm text-rose-300">{error}</p>}
        <p className="text-[10px] text-[var(--text-muted)]">Je selfie wordt niet bewaard. Alleen het resultaat, en pas als jij op "Bewaar" drukt.</p>
      </section>

      {proposal && (
        <section className="rounded-2xl border border-[var(--accent-secondary)] bg-[var(--surface-1)] p-5 space-y-4">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-[var(--accent-secondary)]">Voorstel van Jarvis</p>
            <h3 className="font-serif text-xl text-[var(--text-primary)]">{proposal.analysis.season}</h3>
            <p className="text-sm text-[var(--text-secondary)]">{proposal.analysis.summary}</p>
            <p className="text-xs text-[var(--text-muted)] pt-1">
              Ondertoon: {UNDERTONE[proposal.analysis.undertone]} · Contrast: {proposal.analysis.contrast} · Zekerheid: {proposal.analysis.confidence}
            </p>
          </div>
          <div className="space-y-2">
            <p className="text-xs font-medium text-[var(--text-primary)]">Staan je het best</p>
            <Swatches list={proposal.analysis.bestColours} />
          </div>
          {proposal.analysis.neutrals.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-[var(--text-primary)]">Basiskleuren</p>
              <Swatches list={proposal.analysis.neutrals} />
            </div>
          )}
          {proposal.analysis.avoidColours.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-[var(--text-primary)]">Liever niet dicht bij je gezicht</p>
              <Swatches list={proposal.analysis.avoidColours} />
            </div>
          )}
          {proposal.analysis.metals && <p className="text-sm text-[var(--text-secondary)]"><span className="font-medium text-[var(--text-primary)]">Sieraden: </span>{proposal.analysis.metals}</p>}
          {proposal.face && (
            <div className="flex items-center gap-3 rounded-xl bg-[var(--surface-2)] p-3">
              <FaceMap code={proposal.face} plain className="w-12 h-14 shrink-0" />
              <p className="text-sm text-[var(--text-secondary)]">
                Gezichtsvorm: <span className="text-[var(--text-primary)] font-medium">{FACE_GUIDES[proposal.face].name.toLowerCase()}</span>
                {proposal.faceConfidence ? ` (zekerheid: ${proposal.faceConfidence})` : ''}.
                {selfChosenFace && selfChosenFace !== proposal.face ? ` Jij koos zelf ${FACE_GUIDES[selfChosenFace].name.toLowerCase()}.` : ''}
              </p>
            </div>
          )}
          {proposal.analysis.photoTips.length > 0 && (
            <div className="space-y-1">
              {proposal.analysis.photoTips.map((t) => <p key={t} className="text-[11px] text-[var(--text-muted)] italic">Tip voor een volgende foto: {t}</p>)}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => accept(!selfChosenFace)} className="px-4 py-2 rounded-xl bg-[var(--accent-primary)] text-white text-xs font-medium inline-flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5" /> Bewaar dit
            </button>
            {selfChosenFace && proposal.face && selfChosenFace !== proposal.face && (
              <button type="button" onClick={() => accept(true)} className="px-4 py-2 rounded-xl border border-[var(--accent-secondary)] text-[var(--text-primary)] text-xs font-medium">
                Bewaar, met Jarvis' gezichtsvorm
              </button>
            )}
            <button type="button" onClick={() => setProposal(null)} className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
              Niet bewaren
            </button>
          </div>
        </section>
      )}
    </div>
  );
};
