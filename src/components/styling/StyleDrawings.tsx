import React, { useId } from 'react';
import type { FaceShapeCode, ShapeCode, SilhouetteId } from '../../lib/styleGuide';

/**
 * Eenvoudige lijntekeningen zodat je een snit herkent zonder de naam te kennen.
 * Bewust simpel: herkenbaar, niet modeblad.
 */

const LINE = 'var(--accent-secondary)';
const FILL = 'rgba(189, 160, 120, 0.16)';

type Shape = { d: string; fill?: boolean };

const SLEEVES_TOP: Shape[] = [
  { d: 'M32 24 L22 30 L18 52 L27 54 L32 40', fill: true },
  { d: 'M68 24 L78 30 L82 52 L73 54 L68 40', fill: true },
];

const SLEEVES_JACKET: Shape[] = [
  { d: 'M32 16 L24 22 L18 70 L26 72 L33 40', fill: true },
  { d: 'M68 16 L76 22 L82 70 L74 72 L67 40', fill: true },
];

const DRAWINGS: Record<SilhouetteId, Shape[]> = {
  wrap_dress: [
    { d: 'M34 12 L44 12 L50 30 L56 12 L66 12 L65 44 L35 44 Z', fill: true },
    { d: 'M35 44 L65 44 L78 102 L22 102 Z', fill: true },
    { d: 'M65 44 L38 102' },
    { d: 'M65 44 L74 50 M65 44 L71 56' },
  ],
  fit_flare_dress: [
    { d: 'M36 12 Q50 20 64 12 L62 44 L38 44 Z', fill: true },
    { d: 'M38 44 L62 44 L86 94 Q50 102 14 94 Z', fill: true },
    { d: 'M44 46 L34 96 M56 46 L66 96' },
  ],
  a_line_dress: [{ d: 'M38 12 Q50 18 62 12 L65 30 L80 100 Q50 104 20 100 L35 30 Z', fill: true }],
  empire_dress: [
    { d: 'M36 12 Q50 22 64 12 L64 30 L36 30 Z', fill: true },
    { d: 'M36 30 L64 30 L74 104 Q50 108 26 104 Z', fill: true },
    { d: 'M46 32 L42 104 M54 32 L58 104' },
  ],
  sheath_dress: [
    { d: 'M37 12 Q50 18 63 12 L65 30 L60 46 L65 66 L63 96 L37 96 L35 66 L40 46 L35 30 Z', fill: true },
    { d: 'M44 30 L44 96 M56 30 L56 96' },
  ],
  shift_dress: [{ d: 'M34 12 Q50 18 66 12 L68 96 L32 96 Z', fill: true }],
  bodycon_dress: [
    { d: 'M39 12 Q50 18 61 12 L63 30 L57 46 L63 64 L59 86 L41 86 L37 64 L43 46 L37 30 Z', fill: true },
    { d: 'M42 34 Q50 38 58 34 M41 56 Q50 60 59 56' },
  ],
  a_line_skirt: [
    { d: 'M38 20 L62 20 L62 26 L38 26 Z', fill: true },
    { d: 'M38 26 L62 26 L76 84 Q50 88 24 84 Z', fill: true },
  ],
  pencil_skirt: [
    { d: 'M38 20 L62 20 L62 26 L38 26 Z', fill: true },
    { d: 'M38 26 L62 26 L66 48 L61 84 L39 84 L34 48 Z', fill: true },
    { d: 'M50 74 L50 84' },
  ],
  maxi_skirt: [
    { d: 'M38 14 L62 14 L62 20 L38 20 Z', fill: true },
    { d: 'M38 20 L62 20 Q72 66 80 108 Q50 112 20 108 Q28 66 38 20 Z', fill: true },
    { d: 'M45 22 Q42 66 36 108 M55 22 Q58 66 64 108' },
  ],
  wide_leg_trousers: [
    { d: 'M36 10 L64 10 L64 16 L36 16 Z', fill: true },
    { d: 'M36 16 L64 16 L72 108 L52 108 L50 44 L48 108 L28 108 Z', fill: true },
  ],
  flared_jeans: [
    { d: 'M38 10 L62 10 L62 16 L38 16 Z', fill: true },
    { d: 'M38 16 L62 16 L59 70 L70 108 L53 108 L52 70 L50 42 L48 70 L47 108 L30 108 L41 70 Z', fill: true },
  ],
  straight_trousers: [
    { d: 'M38 10 L62 10 L62 16 L38 16 Z', fill: true },
    { d: 'M38 16 L62 16 L62 108 L52 108 L50 44 L48 108 L38 108 Z', fill: true },
  ],
  skinny_jeans: [
    { d: 'M38 10 L62 10 L62 16 L38 16 Z', fill: true },
    { d: 'M38 16 L62 16 L58 60 L56 108 L51 108 L50 44 L49 108 L44 108 L42 60 Z', fill: true },
  ],
  culottes: [
    { d: 'M36 10 L64 10 L64 16 L36 16 Z', fill: true },
    { d: 'M36 16 L64 16 L74 82 L52 82 L50 44 L48 82 L26 82 Z', fill: true },
  ],
  v_neck: [...SLEEVES_TOP, { d: 'M32 24 L43 19 L50 42 L57 19 L68 24 L68 90 L32 90 Z', fill: true }],
  boat_neck: [...SLEEVES_TOP, { d: 'M32 24 L36 19 Q50 23 64 19 L68 24 L68 90 L32 90 Z', fill: true }],
  turtleneck: [
    ...SLEEVES_TOP,
    { d: 'M43 8 L57 8 L57 20 L43 20 Z', fill: true },
    { d: 'M32 24 L43 20 L57 20 L68 24 L68 90 L32 90 Z', fill: true },
  ],
  peplum_top: [
    ...SLEEVES_TOP,
    { d: 'M32 24 L43 19 Q50 24 57 19 L68 24 L64 56 L36 56 Z', fill: true },
    { d: 'M36 56 L64 56 L76 74 Q50 80 24 74 Z', fill: true },
  ],
  puff_sleeve_top: [
    { d: 'M33 26 Q16 16 18 36 Q20 46 30 44 Z', fill: true },
    { d: 'M67 26 Q84 16 82 36 Q80 46 70 44 Z', fill: true },
    { d: 'M32 24 L43 19 Q50 24 57 19 L68 24 L67 84 L33 84 Z', fill: true },
  ],
  fitted_blazer: [
    ...SLEEVES_JACKET,
    { d: 'M32 16 L44 12 L50 44 L56 12 L68 16 L70 40 L64 58 L70 98 L30 98 L36 58 L30 40 Z', fill: true },
    { d: 'M44 12 L40 30 L50 44 M56 12 L60 30 L50 44 M50 44 L50 98' },
  ],
  cropped_jacket: [
    { d: 'M32 16 L24 22 L18 66 L26 68 L33 40', fill: true },
    { d: 'M68 16 L76 22 L82 66 L74 68 L67 40', fill: true },
    { d: 'M32 16 L44 14 L50 26 L56 14 L68 16 L70 58 L30 58 Z', fill: true },
    { d: 'M50 26 L50 58 M44 14 L42 24 L50 26 M56 14 L58 24 L50 26' },
  ],
  belted_coat: [
    ...SLEEVES_JACKET,
    { d: 'M33 12 L44 10 L50 32 L56 10 L67 12 L66 44 L72 110 L28 110 L34 44 Z', fill: true },
    { d: 'M33 42 L67 42 L67 48 L33 48 Z', fill: true },
    { d: 'M58 48 L62 60 M60 48 L56 60 M50 32 L50 110' },
  ],
  boxy_oversized: [
    { d: 'M26 16 L14 24 L10 64 L22 66 L28 40', fill: true },
    { d: 'M74 16 L86 24 L90 64 L78 66 L72 40', fill: true },
    { d: 'M26 16 L44 12 L50 24 L56 12 L74 16 L76 80 L24 80 Z', fill: true },
  ],
};

export const SilhouetteDrawing: React.FC<{ id: SilhouetteId; className?: string; muted?: boolean }> = ({ id, className, muted }) => (
  <svg viewBox="0 0 100 114" className={className} role="img" aria-hidden="true">
    {DRAWINGS[id].map((s, i) => (
      <path
        key={i}
        d={s.d}
        fill={s.fill ? FILL : 'none'}
        stroke={muted ? 'var(--text-muted)' : LINE}
        strokeWidth={1.6}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    ))}
  </svg>
);

/** Breedtes (halve maat) van schouder, taille en heup per lichaamsvorm. */
const FIGURE: Record<ShapeCode, { s: number; w: number; h: number }> = {
  hourglass: { s: 22, w: 13, h: 22 },
  pear: { s: 17, w: 13, h: 25 },
  rectangle: { s: 19, w: 17, h: 19 },
  inverted_triangle: { s: 25, w: 16, h: 16 },
  apple: { s: 19, w: 22, h: 19 },
};

export const BodyShapeFigure: React.FC<{ code: ShapeCode; className?: string; highlight?: boolean }> = ({ code, className, highlight }) => {
  const { s, w, h } = FIGURE[code];
  const c = 50;
  const d = `M${c - 6} 24 L${c - s} 30 Q${c - s - 1} 44 ${c - w} 60 Q${c - h - 4} 72 ${c - h} 86 L${c - h * 0.5} 128 L${c} 128 L${c + h * 0.5} 128 L${c + h} 86 Q${c + h + 4} 72 ${c + w} 60 Q${c + s + 1} 44 ${c + s} 30 L${c + 6} 24 Z`;
  return (
    <svg viewBox="0 0 100 132" className={className} role="img" aria-hidden="true">
      <circle cx={c} cy={13} r={9} fill={FILL} stroke={highlight ? LINE : 'var(--text-muted)'} strokeWidth={1.6} />
      <path d={d} fill={highlight ? 'rgba(189,160,120,0.28)' : FILL} stroke={highlight ? LINE : 'var(--text-muted)'} strokeWidth={1.6} strokeLinejoin="round" />
      <path d={`M${c - w} 60 L${c + w} 60`} stroke={highlight ? LINE : 'var(--text-muted)'} strokeWidth={1} strokeDasharray="2 2" />
    </svg>
  );
};

// ---------------------------------------------------------------------------
// Gezichtskaart: waar contour, blush en highlight komen
// ---------------------------------------------------------------------------

const FACE_OUTLINE: Record<FaceShapeCode, string> = {
  oval: 'M60 21 C84 21 100 42 100 72 C100 104 82 129 60 129 C38 129 20 104 20 72 C20 42 36 21 60 21 Z',
  round: 'M60 28 C88 28 106 48 106 76 C106 106 86 126 60 126 C34 126 14 106 14 76 C14 48 32 28 60 28 Z',
  square: 'M60 22 C92 22 98 30 98 46 L98 104 C98 120 86 128 60 128 C34 128 22 120 22 104 L22 46 C22 30 28 22 60 22 Z',
  heart: 'M60 22 C92 22 104 36 104 58 C104 88 82 112 60 132 C38 112 16 88 16 58 C16 36 28 22 60 22 Z',
  long: 'M60 14 C86 14 92 26 92 42 L92 108 C92 130 78 140 60 140 C42 140 28 130 28 108 L28 42 C28 26 34 14 60 14 Z',
  diamond: 'M60 20 C74 20 82 32 88 46 L102 74 C94 100 78 120 60 132 C42 120 26 100 18 74 L32 46 C38 32 46 20 60 20 Z',
};

type Zone = { kind: 'contour' | 'blush' | 'highlight'; cx: number; cy: number; rx: number; ry: number; rot?: number };

const ZONES: Record<FaceShapeCode, Zone[]> = {
  oval: [
    { kind: 'contour', cx: 32, cy: 94, rx: 12, ry: 4, rot: -20 },
    { kind: 'blush', cx: 38, cy: 88, rx: 9, ry: 6, rot: -20 },
    { kind: 'highlight', cx: 35, cy: 78, rx: 9, ry: 3, rot: -20 },
    { kind: 'highlight', cx: 60, cy: 82, rx: 2, ry: 11 },
    { kind: 'highlight', cx: 60, cy: 122, rx: 5, ry: 2.5 },
  ],
  round: [
    { kind: 'contour', cx: 28, cy: 98, rx: 13, ry: 4, rot: -35 },
    { kind: 'contour', cx: 22, cy: 56, rx: 5, ry: 11 },
    { kind: 'blush', cx: 34, cy: 82, rx: 9, ry: 5, rot: -35 },
    { kind: 'highlight', cx: 60, cy: 46, rx: 6, ry: 8 },
    { kind: 'highlight', cx: 60, cy: 84, rx: 2, ry: 11 },
    { kind: 'highlight', cx: 60, cy: 118, rx: 5, ry: 3 },
  ],
  square: [
    { kind: 'contour', cx: 28, cy: 112, rx: 7, ry: 9, rot: 35 },
    { kind: 'contour', cx: 27, cy: 46, rx: 6, ry: 10 },
    { kind: 'blush', cx: 40, cy: 90, rx: 8, ry: 7 },
    { kind: 'highlight', cx: 60, cy: 42, rx: 7, ry: 7 },
    { kind: 'highlight', cx: 60, cy: 120, rx: 5, ry: 3 },
  ],
  heart: [
    { kind: 'contour', cx: 23, cy: 50, rx: 6, ry: 12 },
    { kind: 'contour', cx: 32, cy: 30, rx: 8, ry: 3.5, rot: -25 },
    { kind: 'contour', cx: 60, cy: 128, rx: 4, ry: 2 },
    { kind: 'blush', cx: 34, cy: 94, rx: 10, ry: 5, rot: -5 },
    { kind: 'highlight', cx: 42, cy: 76, rx: 7, ry: 3, rot: -10 },
    { kind: 'highlight', cx: 60, cy: 116, rx: 7, ry: 3 },
  ],
  long: [
    { kind: 'contour', cx: 60, cy: 19, rx: 22, ry: 4 },
    { kind: 'contour', cx: 60, cy: 135, rx: 14, ry: 3 },
    { kind: 'blush', cx: 38, cy: 92, rx: 11, ry: 5 },
    { kind: 'highlight', cx: 38, cy: 81, rx: 10, ry: 3 },
  ],
  diamond: [
    { kind: 'contour', cx: 28, cy: 86, rx: 8, ry: 4, rot: -20 },
    { kind: 'blush', cx: 40, cy: 90, rx: 8, ry: 6 },
    { kind: 'highlight', cx: 60, cy: 42, rx: 8, ry: 6 },
    { kind: 'highlight', cx: 60, cy: 120, rx: 5, ry: 3 },
  ],
};

export const ZONE_COLOURS = {
  contour: 'rgba(110, 68, 42, 0.95)',
  blush: 'rgba(230, 120, 135, 0.7)',
  highlight: 'rgba(255, 238, 200, 0.85)',
} as const;

export const FaceMap: React.FC<{ code: FaceShapeCode; className?: string; plain?: boolean }> = ({ code, className, plain }) => {
  const uid = useId().replace(/:/g, '');
  const zones = ZONES[code].flatMap((z) => (z.cx === 60 ? [z] : [z, { ...z, cx: 120 - z.cx, rot: z.rot ? -z.rot : undefined }]));
  return (
    <svg viewBox="0 0 120 150" className={className} role="img" aria-hidden="true">
      <defs>
        <filter id={`blur-${uid}`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="1.6" />
        </filter>
        <clipPath id={`face-${uid}`}>
          <path d={FACE_OUTLINE[code]} />
        </clipPath>
      </defs>
      <path d={FACE_OUTLINE[code]} fill="rgba(232, 200, 175, 0.22)" stroke={LINE} strokeWidth={1.6} />
      {!plain && (
        <g clipPath={`url(#face-${uid})`}>
        {zones.map((z, i) => (
          <ellipse
            key={i}
            cx={z.cx}
            cy={z.cy}
            rx={z.rx}
            ry={z.ry}
            transform={z.rot ? `rotate(${z.rot} ${z.cx} ${z.cy})` : undefined}
            fill={ZONE_COLOURS[z.kind]}
            filter={`url(#blur-${uid})`}
          />
        ))}
        </g>
      )}
      {/* gezichtje */}
      <path d="M40 62 Q46 58 52 62 M68 62 Q74 58 80 62" stroke="var(--text-secondary)" strokeWidth={1.4} fill="none" strokeLinecap="round" />
      <ellipse cx={46} cy={68} rx={4} ry={2} fill="var(--text-secondary)" opacity={0.7} />
      <ellipse cx={74} cy={68} rx={4} ry={2} fill="var(--text-secondary)" opacity={0.7} />
      <path d="M60 72 L57 92 Q60 95 63 92" stroke="var(--text-secondary)" strokeWidth={1.2} fill="none" strokeLinecap="round" />
      <path d="M50 106 Q60 112 70 106 Q60 103 50 106 Z" fill="rgba(176, 82, 92, 0.8)" />
    </svg>
  );
};
