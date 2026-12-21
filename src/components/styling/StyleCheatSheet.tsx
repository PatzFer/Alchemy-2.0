import React, { useState } from 'react';
import { Check, X, Ruler, Palette, Sparkles, Info } from 'lucide-react';
import type { BodyMeasurementEntry, FoundationPersonalStyling, PersonalStyleState, ProgressLog } from '../../types';
import {
  FACE_GUIDES,
  SHAPE_GUIDES,
  SILHOUETTES,
  colourCheckDue,
  confirmShape,
  formatDateNl,
  makeupColourTips,
  paletteForCheatSheet,
  petiteTips,
  resolveShape,
  shapeNotice,
  type FaceShapeCode,
  type ShapeCode,
  type SilhouetteId,
  type Swatch,
} from '../../lib/styleGuide';
import { BodyShapeFigure, FaceMap, SilhouetteDrawing, ZONE_COLOURS } from './StyleDrawings';

interface Props {
  personalStyle: PersonalStyleState;
  onUpdateStyle: (style: PersonalStyleState) => void;
  foundationStyling: FoundationPersonalStyling;
  latestMeasurement?: BodyMeasurementEntry;
  progressLogs?: ProgressLog[];
  heightCm?: number;
  currentWeightKg?: number;
  today: string;
  onGoToColourCheck: () => void;
}

const card = 'rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-4';
const h2 = 'font-serif text-xl text-[var(--text-primary)]';
const small = 'text-xs text-[var(--text-secondary)] leading-relaxed';

const SwatchRow: React.FC<{ list: Swatch[]; crossed?: boolean }> = ({ list, crossed }) => (
  <div className="flex flex-wrap gap-3">
    {list.map((s) => (
      <div key={s.name + s.hex} className="flex flex-col items-center gap-1 w-16">
        <div className="relative w-12 h-12 rounded-full border border-[var(--border-subtle)]" style={{ backgroundColor: s.hex }}>
          {crossed && <X className="absolute inset-0 m-auto w-6 h-6 text-white drop-shadow" />}
        </div>
        <span className="text-[10px] text-center text-[var(--text-secondary)] leading-tight">{s.name}</span>
      </div>
    ))}
  </div>
);

const SilhouetteCard: React.FC<{ id: SilhouetteId; good: boolean }> = ({ id, good }) => {
  const info = SILHOUETTES[id];
  return (
    <div className={`rounded-xl border p-3 flex flex-col items-center text-center gap-1 ${good ? 'border-[var(--border-subtle)] bg-[var(--surface-2)]' : 'border-dashed border-[var(--border-subtle)]'}`}>
      <SilhouetteDrawing id={id} muted={!good} className="w-20 h-24" />
      <div className="flex items-center gap-1 text-xs font-medium text-[var(--text-primary)]">
        {good ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <X className="w-3.5 h-3.5 text-rose-400" />}
        {info.name}
      </div>
      <p className="text-[10px] text-[var(--text-muted)] leading-snug">{info.what}</p>
    </div>
  );
};

export const StyleCheatSheet: React.FC<Props> = ({
  personalStyle,
  onUpdateStyle,
  foundationStyling,
  latestMeasurement,
  progressLogs,
  heightCm,
  currentWeightKg,
  today,
  onGoToColourCheck,
}) => {
  const [pickShape, setPickShape] = useState(false);
  const [pickFace, setPickFace] = useState(false);
  const shape = resolveShape(personalStyle, latestMeasurement, progressLogs);
  const guide = SHAPE_GUIDES[shape.code];
  const notice = shapeNotice(personalStyle, latestMeasurement, currentWeightKg, progressLogs);
  const palette = paletteForCheatSheet(
    personalStyle,
    foundationStyling.colourDNA?.primaryColors ?? [],
    foundationStyling.colourDNA?.colorsToAvoid ?? [],
  );
  const petite = petiteTips(heightCm);
  const face = personalStyle.faceShape ? FACE_GUIDES[personalStyle.faceShape] : null;
  const colourDue = colourCheckDue(personalStyle, today);

  const chooseShape = (code: ShapeCode) => {
    onUpdateStyle(confirmShape(personalStyle, code, today, currentWeightKg));
    setPickShape(false);
  };
  const dismissNotice = () => {
    if (!notice) return;
    const key = notice.kind === 'remeasure' ? `weight:${currentWeightKg}` : latestMeasurement?.date;
    onUpdateStyle({ ...personalStyle, shapeNoticeDismissedFor: key });
  };
  const chooseFace = (code: FaceShapeCode) => {
    onUpdateStyle({ ...personalStyle, faceShape: code, faceShapeSource: 'self' });
    setPickFace(false);
  };

  return (
    <div className="space-y-6">
      {notice && (
        <div className="rounded-2xl border border-[var(--accent-secondary)] bg-[var(--surface-2)] p-4 space-y-3">
          <div className="flex items-start gap-3">
            <Ruler className="w-5 h-5 text-[var(--accent-secondary)] shrink-0 mt-0.5" />
            <p className="text-sm text-[var(--text-primary)] leading-relaxed">{notice.message}</p>
          </div>
          <div className="flex flex-wrap gap-2 pl-8">
            {notice.kind !== 'remeasure' ? (
              <>
                <button type="button" onClick={() => chooseShape(notice.to)} className="px-4 py-2 rounded-xl bg-[var(--accent-primary)] text-white text-xs font-medium">
                  Ja, pas aan
                </button>
                <button type="button" onClick={dismissNotice} className="px-4 py-2 rounded-xl bg-[var(--surface-1)] text-[var(--text-secondary)] text-xs font-medium border border-[var(--border-subtle)]">
                  Nee, laat zo
                </button>
              </>
            ) : (
              <button type="button" onClick={dismissNotice} className="px-4 py-2 rounded-xl bg-[var(--surface-1)] text-[var(--text-secondary)] text-xs font-medium border border-[var(--border-subtle)]">
                Oké, ik meet later (Gezondheid → Voortgang)
              </button>
            )}
          </div>
        </div>
      )}

      {/* 1. Vorm */}
      <section className={card}>
        <div className="flex flex-col sm:flex-row gap-5 items-start">
          <BodyShapeFigure code={shape.code} highlight className="w-24 h-32 shrink-0 mx-auto sm:mx-0" />
          <div className="space-y-2 flex-1">
            <p className="text-[11px] uppercase tracking-wider text-[var(--accent-secondary)]">Jouw vorm</p>
            <h2 className={h2}>{guide.name}</h2>
            <p className={small}>{guide.looksLike}</p>
            <p className="text-sm text-[var(--text-primary)]">
              <span className="font-medium">Het doel: </span>
              {guide.goal}
            </p>
            <p className="text-[11px] text-[var(--text-muted)] flex items-start gap-1">
              <Info className="w-3.5 h-3.5 shrink-0 mt-px" /> {shape.basis}
            </p>
            <button type="button" onClick={() => setPickShape((v) => !v)} className="text-xs text-[var(--accent-secondary)] underline underline-offset-2">
              {pickShape ? 'Sluiten' : shape.source === 'saved' ? 'Andere vorm kiezen' : 'Klopt dit? Kies zelf'}
            </button>
          </div>
        </div>
        {pickShape && (
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 pt-2">
            {(Object.keys(SHAPE_GUIDES) as ShapeCode[]).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => chooseShape(code)}
                className={`rounded-xl border p-2 flex flex-col items-center gap-1 ${code === shape.code ? 'border-[var(--accent-secondary)] bg-[var(--surface-2)]' : 'border-[var(--border-subtle)]'}`}
              >
                <BodyShapeFigure code={code} highlight={code === shape.code} className="w-12 h-16" />
                <span className="text-[11px] text-[var(--text-primary)]">{SHAPE_GUIDES[code].name}</span>
                <span className="text-[10px] text-[var(--text-muted)] leading-tight">{SHAPE_GUIDES[code].looksLike.split('.')[0]}.</span>
              </button>
            ))}
          </div>
        )}
        <ul className="space-y-1.5">
          {guide.tips.map((tip) => (
            <li key={tip} className="text-sm text-[var(--text-secondary)] flex gap-2">
              <span className="text-[var(--accent-secondary)]">✦</span>
              {tip}
            </li>
          ))}
        </ul>
      </section>

      {/* 2. Snitten */}
      <section className={card}>
        <div>
          <h2 className={h2}>Snitten die je goed staan</h2>
          <p className={small}>Neem deze mee als geheugensteuntje als je gaat shoppen.</p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {guide.good.map((id) => (
            <SilhouetteCard key={id} id={id} good />
          ))}
        </div>
        <h3 className="font-serif text-lg text-[var(--text-primary)] pt-2">Liever niet (of alleen met een truc)</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {guide.lessGood.map((id) => (
            <SilhouetteCard key={id} id={id} good={false} />
          ))}
        </div>
      </section>

      {petite.length > 0 && (
        <section className={card}>
          <h2 className={h2}>Klein en fijn ({(heightCm! / 100).toFixed(2).replace('.', ',')} m)</h2>
          <ul className="space-y-1.5">
            {petite.map((tip) => (
              <li key={tip} className="text-sm text-[var(--text-secondary)] flex gap-2">
                <span className="text-[var(--accent-secondary)]">✦</span>
                {tip}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 3. Kleuren */}
      <section className={card}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-[var(--accent-secondary)]">Jouw kleuren</p>
            <h2 className={h2}>
              {personalStyle.colourAnalysis ? personalStyle.colourAnalysis.season : 'Warm en aards (uit je stijlprofiel)'}
            </h2>
            <p className={small}>
              {personalStyle.colourAnalysis
                ? `${personalStyle.colourAnalysis.summary} Kleurencheck van ${formatDateNl(personalStyle.colourAnalysis.date)}.`
                : 'Dit zijn de kleuren uit je stijlprofiel. Een kleurencheck met een selfie maakt het persoonlijker.'}
            </p>
          </div>
          <Palette className="w-5 h-5 text-[var(--accent-secondary)] shrink-0" />
        </div>
        {palette.best.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-medium text-[var(--text-primary)]">Staan je het best</p>
            <SwatchRow list={palette.best} />
          </div>
        )}
        {palette.neutrals.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-medium text-[var(--text-primary)]">Basiskleuren (broeken, jassen, schoenen)</p>
            <SwatchRow list={palette.neutrals} />
          </div>
        )}
        {(palette.avoid.length > 0 || palette.avoidText.length > 0) && (
          <div className="space-y-2">
            <p className="text-xs font-medium text-[var(--text-primary)]">Liever niet dicht bij je gezicht</p>
            {palette.avoid.length > 0 && <SwatchRow list={palette.avoid} crossed />}
            {palette.avoidText.map((t) => (
              <p key={t} className="text-xs text-[var(--text-secondary)]">✗ {t}</p>
            ))}
          </div>
        )}
        {personalStyle.colourAnalysis?.metals && (
          <p className="text-xs text-[var(--text-secondary)]">
            <span className="font-medium text-[var(--text-primary)]">Sieraden: </span>
            {personalStyle.colourAnalysis.metals}
          </p>
        )}
        {colourDue && (
          <button type="button" onClick={onGoToColourCheck} className="px-4 py-2 rounded-xl bg-[var(--accent-primary)] text-white text-xs font-medium inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            {personalStyle.colourAnalysis ? 'Tijd voor een nieuwe kleurencheck' : 'Doe de kleurencheck'}
          </button>
        )}
      </section>

      {/* 4. Schmink */}
      <section className={card}>
        <div>
          <p className="text-[11px] uppercase tracking-wider text-[var(--accent-secondary)]">Schmink</p>
          <h2 className={h2}>{face ? `Je gezicht: ${face.name.toLowerCase()}` : 'Waar zet je contour, blush en highlight?'}</h2>
          <p className={small}>
            {face
              ? `${face.goal}${personalStyle.faceShapeSource === 'ai' ? ' (Geschat uit je selfie.)' : ''}`
              : 'Kies je gezichtsvorm hieronder, of laat de kleurencheck hem schatten uit je selfie.'}
          </p>
        </div>
        {face ? (
          <div className="flex flex-col sm:flex-row gap-5 items-start">
            <FaceMap code={face.code} className="w-40 h-48 shrink-0 mx-auto sm:mx-0" />
            <div className="space-y-3 flex-1">
              <div className="flex flex-wrap gap-3 text-[11px] text-[var(--text-secondary)]">
                {(['contour', 'blush', 'highlight'] as const).map((k) => (
                  <span key={k} className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-full" style={{ backgroundColor: ZONE_COLOURS[k] }} />
                    {k === 'contour' ? 'Contour (donker)' : k === 'blush' ? 'Blush' : 'Highlight (licht)'}
                  </span>
                ))}
              </div>
              <p className="text-sm text-[var(--text-secondary)]"><span className="font-medium text-[var(--text-primary)]">Contour: </span>{face.contour}</p>
              <p className="text-sm text-[var(--text-secondary)]"><span className="font-medium text-[var(--text-primary)]">Blush: </span>{face.blush}</p>
              <p className="text-sm text-[var(--text-secondary)]"><span className="font-medium text-[var(--text-primary)]">Highlight: </span>{face.highlight}</p>
              <p className="text-[11px] text-[var(--text-muted)]">Altijd goed uitvegen, liever te weinig dan te veel. Contour is schaduw, geen streep.</p>
            </div>
          </div>
        ) : null}
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-[var(--text-primary)]">Kleuren voor je make-up</p>
          {makeupColourTips(personalStyle.colourAnalysis?.undertone).map((t) => (
            <p key={t} className="text-sm text-[var(--text-secondary)]">✦ {t}</p>
          ))}
        </div>
        <button type="button" onClick={() => setPickFace((v) => !v)} className="text-xs text-[var(--accent-secondary)] underline underline-offset-2">
          {pickFace ? 'Sluiten' : face ? 'Andere gezichtsvorm kiezen' : 'Kies je gezichtsvorm'}
        </button>
        {(pickFace || !face) && (
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {(Object.keys(FACE_GUIDES) as FaceShapeCode[]).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => chooseFace(code)}
                className={`rounded-xl border p-2 flex flex-col items-center gap-1 ${face?.code === code ? 'border-[var(--accent-secondary)] bg-[var(--surface-2)]' : 'border-[var(--border-subtle)]'}`}
              >
                <FaceMap code={code} plain className="w-12 h-14" />
                <span className="text-[11px] text-[var(--text-primary)]">{FACE_GUIDES[code].name}</span>
                <span className="text-[10px] text-[var(--text-muted)] leading-tight">{FACE_GUIDES[code].looksLike.split('.')[0]}.</span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* 5. Jouw stijl in het kort */}
      <section className={card}>
        <h2 className={h2}>Jouw stijl in één zin</h2>
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{foundationStyling.styleDNA?.essence}</p>
        {foundationStyling.styleFormula && (
          <p className="text-sm text-[var(--text-primary)]">
            <span className="font-medium">Formule: </span>
            {foundationStyling.styleFormula}
          </p>
        )}
      </section>
    </div>
  );
};
