/**
 * Styling spiekbrief: lichaamsvormen, snitten (met tekening-id), petite-tips,
 * en het eerlijk opmerken wanneer je vorm of kleuren een nieuwe check verdienen.
 * Alles hier is puur (geen React, geen netwerk) zodat het testbaar blijft.
 */
import type { BodyMeasurementEntry, PersonalStyleState, ProgressLog } from '../types';
import { calculateEstimatedBodyShape } from './healthUtils';

export type ShapeCode = 'hourglass' | 'pear' | 'inverted_triangle' | 'rectangle' | 'apple';

export type SilhouetteId =
  | 'wrap_dress'
  | 'fit_flare_dress'
  | 'a_line_dress'
  | 'empire_dress'
  | 'sheath_dress'
  | 'shift_dress'
  | 'bodycon_dress'
  | 'a_line_skirt'
  | 'pencil_skirt'
  | 'maxi_skirt'
  | 'wide_leg_trousers'
  | 'flared_jeans'
  | 'straight_trousers'
  | 'skinny_jeans'
  | 'culottes'
  | 'v_neck'
  | 'boat_neck'
  | 'turtleneck'
  | 'peplum_top'
  | 'puff_sleeve_top'
  | 'fitted_blazer'
  | 'cropped_jacket'
  | 'belted_coat'
  | 'boxy_oversized';

export interface SilhouetteInfo {
  id: SilhouetteId;
  name: string;
  /** Eén zin: wat is het, zodat je het herkent in de winkel. */
  what: string;
  group: 'Jurken' | 'Rokken' | 'Broeken' | 'Tops & halslijnen' | 'Jassen';
}

export const SILHOUETTES: Record<SilhouetteId, SilhouetteInfo> = {
  wrap_dress: { id: 'wrap_dress', name: 'Wikkeljurk', what: 'Sluit over elkaar met een strik of knoop opzij, met een V-hals.', group: 'Jurken' },
  fit_flare_dress: { id: 'fit_flare_dress', name: 'Fit & flare', what: 'Aansluitend bovenstuk tot de taille, daarna een rok die wijd uitloopt.', group: 'Jurken' },
  a_line_dress: { id: 'a_line_dress', name: 'A-lijn jurk', what: 'Wordt naar onder geleidelijk breder, zoals de letter A.', group: 'Jurken' },
  empire_dress: { id: 'empire_dress', name: 'Empire-jurk', what: 'Naad net onder de borst, daarna valt de stof los naar beneden.', group: 'Jurken' },
  sheath_dress: { id: 'sheath_dress', name: 'Kokerjurk', what: 'Volgt je lijf van boven tot onder, met naden die de taille vormen.', group: 'Jurken' },
  shift_dress: { id: 'shift_dress', name: 'Rechte jurk (shift)', what: 'Recht en los, zonder taille. Hangt van de schouders naar beneden.', group: 'Jurken' },
  bodycon_dress: { id: 'bodycon_dress', name: 'Bodycon', what: 'Strak, rekbaar, zit als een tweede huid.', group: 'Jurken' },
  a_line_skirt: { id: 'a_line_skirt', name: 'A-lijn rok', what: 'Zit aan de taille en loopt zacht wijd uit.', group: 'Rokken' },
  pencil_skirt: { id: 'pencil_skirt', name: 'Kokerrok (pencil)', what: 'Recht en smal, volgt heup en dij tot aan de knie.', group: 'Rokken' },
  maxi_skirt: { id: 'maxi_skirt', name: 'Lange soepele rok', what: 'Tot je enkels, met stof die beweegt als je loopt.', group: 'Rokken' },
  wide_leg_trousers: { id: 'wide_leg_trousers', name: 'Wijde broek, hoge taille', what: 'Zit hoog op je taille en valt wijd en recht tot op je schoen.', group: 'Broeken' },
  flared_jeans: { id: 'flared_jeans', name: 'Flared / bootcut', what: 'Aansluitend tot de knie, daaronder wijder: jaren 70.', group: 'Broeken' },
  straight_trousers: { id: 'straight_trousers', name: 'Rechte broek', what: 'Even breed van heup tot enkel.', group: 'Broeken' },
  skinny_jeans: { id: 'skinny_jeans', name: 'Skinny', what: 'Strak tot aan de enkel.', group: 'Broeken' },
  culottes: { id: 'culottes', name: 'Culotte', what: 'Wijde broek die stopt halverwege de kuit.', group: 'Broeken' },
  v_neck: { id: 'v_neck', name: 'V-hals', what: 'Halslijn in een V-vorm: maakt je hals langer.', group: 'Tops & halslijnen' },
  boat_neck: { id: 'boat_neck', name: 'Boothals', what: 'Brede, rechte halslijn van schouder tot schouder.', group: 'Tops & halslijnen' },
  turtleneck: { id: 'turtleneck', name: 'Col', what: 'Hoge kraag die je hals bedekt.', group: 'Tops & halslijnen' },
  peplum_top: { id: 'peplum_top', name: 'Peplum-top', what: 'Getailleerde top met een klein rokje (volant) op de heup.', group: 'Tops & halslijnen' },
  puff_sleeve_top: { id: 'puff_sleeve_top', name: 'Pofmouwen', what: 'Mouwen met extra volume aan de schouder.', group: 'Tops & halslijnen' },
  fitted_blazer: { id: 'fitted_blazer', name: 'Getailleerde blazer', what: 'Colbert dat bij de taille smaller wordt.', group: 'Jassen' },
  cropped_jacket: { id: 'cropped_jacket', name: 'Kort jasje', what: 'Stopt op je taille, zoals een kort leren of suède jasje.', group: 'Jassen' },
  belted_coat: { id: 'belted_coat', name: 'Jas met ceintuur', what: 'Lange jas die je dichtknoopt met een riem rond de taille.', group: 'Jassen' },
  boxy_oversized: { id: 'boxy_oversized', name: 'Oversized / boxy', what: 'Recht, wijd en vierkant, zonder taille.', group: 'Jassen' },
};

export interface ShapeGuide {
  code: ShapeCode;
  name: string;
  /** Hoe herken je het, in gewone woorden. */
  looksLike: string;
  /** Het ene doel waar al het advies om draait. */
  goal: string;
  good: SilhouetteId[];
  lessGood: SilhouetteId[];
  tips: string[];
}

export const SHAPE_GUIDES: Record<ShapeCode, ShapeGuide> = {
  pear: {
    code: 'pear',
    name: 'Peer (met taille)',
    looksLike: 'Je heupen zijn breder dan je schouders en borst, en je hebt een duidelijke taille.',
    goal: 'Je taille laten zien en boven wat meer aandacht geven, zodat alles mooi in balans is.',
    good: ['wrap_dress', 'fit_flare_dress', 'a_line_skirt', 'a_line_dress', 'wide_leg_trousers', 'flared_jeans', 'boat_neck', 'v_neck', 'cropped_jacket', 'fitted_blazer', 'maxi_skirt'],
    lessGood: ['pencil_skirt', 'skinny_jeans', 'peplum_top', 'bodycon_dress', 'boxy_oversized'],
    tips: [
      'Opvallende kleur, print of detail boven; rustig en donkerder onder.',
      'Laat de zoom van een top of jas nooit precies op het breedste punt van je heup stoppen.',
      'Stop je top in of draag een riem: je taille is je troef.',
      'Broek of rok die soepel over heup en dij valt, niet strak spant.',
    ],
  },
  hourglass: {
    code: 'hourglass',
    name: 'Zandloper',
    looksLike: 'Schouders en heupen zijn ongeveer even breed, met een duidelijk smallere taille.',
    goal: 'Je taille volgen: kleding die je vorm laat zien zonder te verbergen.',
    good: ['wrap_dress', 'fit_flare_dress', 'sheath_dress', 'pencil_skirt', 'wide_leg_trousers', 'flared_jeans', 'v_neck', 'fitted_blazer', 'belted_coat'],
    lessGood: ['shift_dress', 'boxy_oversized', 'empire_dress', 'culottes'],
    tips: [
      'Altijd iets dat de taille aangeeft: naden, een riem of een wikkel.',
      'Soepele stoffen die meebewegen, geen stugge vierkante stoffen.',
      'Wijde kleding? Dan één ding aansluitend, bijvoorbeeld wijd onder en een ingestopt topje boven.',
    ],
  },
  rectangle: {
    code: 'rectangle',
    name: 'Rechthoek',
    looksLike: 'Schouders, taille en heupen zijn ongeveer even breed.',
    goal: 'Een taille maken en wat ronding toevoegen.',
    good: ['peplum_top', 'fit_flare_dress', 'wrap_dress', 'a_line_skirt', 'belted_coat', 'boat_neck', 'flared_jeans', 'puff_sleeve_top'],
    lessGood: ['shift_dress', 'boxy_oversized', 'straight_trousers'],
    tips: [
      'Een riem op je taille doet wonderen.',
      'Volume boven én onder (pofmouw en wijde rok) laat je taille smaller lijken.',
      'Kies stoffen met wat beweging of textuur.',
    ],
  },
  inverted_triangle: {
    code: 'inverted_triangle',
    name: 'Omgekeerde driehoek',
    looksLike: 'Je schouders of borst zijn breder dan je heupen.',
    goal: 'Je schouders zachter maken en onder wat meer volume geven.',
    good: ['v_neck', 'a_line_skirt', 'wide_leg_trousers', 'flared_jeans', 'fit_flare_dress', 'wrap_dress', 'maxi_skirt'],
    lessGood: ['boat_neck', 'puff_sleeve_top', 'skinny_jeans', 'pencil_skirt', 'cropped_jacket'],
    tips: [
      'Rustige, donkere kleur boven; kleur of print onder.',
      'Geen schoudervullingen of brede kragen.',
      'V-hals of diepe halslijn maakt je bovenlijf smaller.',
    ],
  },
  apple: {
    code: 'apple',
    name: 'Appel',
    looksLike: 'Je draagt meer rond je buik en taille, vaak met slanke benen.',
    goal: 'Een lange rechte lijn maken en je benen en hals laten zien.',
    good: ['empire_dress', 'v_neck', 'a_line_dress', 'shift_dress', 'straight_trousers', 'wrap_dress', 'belted_coat'],
    lessGood: ['bodycon_dress', 'turtleneck', 'peplum_top', 'cropped_jacket'],
    tips: [
      'Open jas of lang vest over een effen top maakt je langer.',
      'Stoffen die vallen, niet plakken.',
      'Laat je benen zien: rechte broek of jurk tot net boven de knie.',
    ],
  },
};

/** Petite-regels: alles onder 1,60 m. */
export function petiteTips(heightCm?: number): string[] {
  if (!heightCm || heightCm >= 160) return [];
  return [
    'Hoge taille maakt je benen langer.',
    'Dezelfde kleur van boven tot onder (of broek en schoenen in één kleur) maakt je langer.',
    'Midi net onder de knie of maxi tot op de enkel. Stoppen halverwege de kuit maakt kleiner.',
    'Korte jasjes die op de taille stoppen werken beter dan halflange jassen.',
    'Liever kleine tot middelgrote prints dan heel grote.',
  ];
}

export type ShapeSource = 'measured' | 'saved' | 'profile';

export interface ResolvedShape {
  code: ShapeCode;
  source: ShapeSource;
  /** Gewone uitleg waar het op gebaseerd is. */
  basis: string;
}

const KNOWN_CODES: ShapeCode[] = ['hourglass', 'pear', 'inverted_triangle', 'rectangle', 'apple'];

export function isShapeCode(value: unknown): value is ShapeCode {
  return typeof value === 'string' && (KNOWN_CODES as string[]).includes(value);
}

export function latestMeasurementOf(history: BodyMeasurementEntry[] = []): BodyMeasurementEntry | undefined {
  return [...history].sort((a, b) => b.date.localeCompare(a.date))[0];
}

/**
 * Welke vorm tonen we? Eerst wat jij bevestigd hebt, anders wat je metingen zeggen,
 * anders een voorzichtige schatting uit je stijlprofiel (taille + rondingen onder = peer).
 */
export function resolveShape(style: PersonalStyleState, latest?: BodyMeasurementEntry, logs?: ProgressLog[]): ResolvedShape {
  if (isShapeCode(style.bodyShape)) {
    return {
      code: style.bodyShape,
      source: 'saved',
      basis: style.bodyShapeConfirmedAt
        ? `Door jou bevestigd op ${formatDateNl(style.bodyShapeConfirmedAt)}.`
        : 'Door jou opgeslagen.',
    };
  }
  const measured = calculateEstimatedBodyShape(latest, logs);
  if (measured.isReliable && isShapeCode(measured.shapeCode)) {
    return { code: measured.shapeCode, source: 'measured', basis: 'Berekend uit je laatste metingen. Nog niet door jou bevestigd.' };
  }
  return {
    code: 'pear',
    source: 'profile',
    basis: 'Een eerste schatting uit je stijlprofiel (duidelijke taille, rondingen in heup en dij). Meet je taille en heup voor zekerheid.',
  };
}

export type ShapeNotice =
  | { kind: 'confirm_first'; to: ShapeCode; message: string }
  | { kind: 'changed'; from: ShapeCode; to: ShapeCode; message: string }
  | { kind: 'remeasure'; weightDeltaKg: number; message: string };

const WEIGHT_REMEASURE_KG = 3;

/**
 * Moet de app je iets zeggen over je vorm?
 * - Metingen zeggen iets anders dan wat bewaard is: voorstel om te wijzigen (pas na jouw akkoord).
 * - Je gewicht is flink veranderd sinds je vorm bevestigd werd en er zijn geen nieuwe metingen: vraag om opnieuw te meten.
 */
export function shapeNotice(
  style: PersonalStyleState,
  latest: BodyMeasurementEntry | undefined,
  currentWeightKg: number | undefined,
  logs?: ProgressLog[],
): ShapeNotice | null {
  const measured = calculateEstimatedBodyShape(latest, logs);
  const measuredCode = measured.isReliable && isShapeCode(measured.shapeCode) ? measured.shapeCode : null;
  const saved = isShapeCode(style.bodyShape) ? style.bodyShape : null;

  if (measuredCode && latest && latest.date !== style.shapeNoticeDismissedFor) {
    if (!saved) {
      return {
        kind: 'confirm_first',
        to: measuredCode,
        message: `Op basis van je metingen lijk je een ${SHAPE_GUIDES[measuredCode].name.toLowerCase()}. Klopt dat voor jou? Dan zet ik je spiekbrief daarop.`,
      };
    }
    if (saved !== measuredCode) {
      return {
        kind: 'changed',
        from: saved,
        to: measuredCode,
        message: `Je nieuwe metingen wijzen eerder op ${SHAPE_GUIDES[measuredCode].name.toLowerCase()} dan op ${SHAPE_GUIDES[saved].name.toLowerCase()}. Zal ik je spiekbrief aanpassen?`,
      };
    }
  }

  const basisWeight = style.bodyShapeBasisWeightKg;
  if (saved && basisWeight && currentWeightKg) {
    const delta = Math.round((currentWeightKg - basisWeight) * 10) / 10;
    const measuredAfterConfirm = latest && style.bodyShapeConfirmedAt && latest.date > style.bodyShapeConfirmedAt;
    if (Math.abs(delta) >= WEIGHT_REMEASURE_KG && !measuredAfterConfirm && style.shapeNoticeDismissedFor !== `weight:${currentWeightKg}`) {
      return {
        kind: 'remeasure',
        weightDeltaKg: delta,
        message: `Je gewicht is ${delta > 0 ? '+' : ''}${delta.toString().replace('.', ',')} kg veranderd sinds je vorm bevestigd is. Meet je borst, taille en heup eens opnieuw, dan kijk ik of je spiekbrief nog klopt.`,
      };
    }
  }
  return null;
}

/** Wat bewaren we als jij een vorm bevestigt. */
export function confirmShape(style: PersonalStyleState, code: ShapeCode, today: string, weightKg?: number): PersonalStyleState {
  return {
    ...style,
    bodyShape: code,
    bodyShapeConfirmedAt: today,
    bodyShapeBasisWeightKg: weightKg ?? style.bodyShapeBasisWeightKg,
    shapeNoticeDismissedFor: undefined,
  };
}

const COLOUR_RECHECK_DAYS = 180;

/** Een kleurencheck is af en toe goed: als er nog geen is, of na een half jaar. */
export function colourCheckDue(style: PersonalStyleState, today: string): boolean {
  const last = style.colourAnalysis?.date;
  if (!last) return true;
  const days = (Date.parse(today) - Date.parse(last)) / 86_400_000;
  return Number.isFinite(days) && days >= COLOUR_RECHECK_DAYS;
}

export interface Swatch {
  name: string;
  hex: string;
  note?: string;
}

export function isHex(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

function cleanSwatches(list: unknown, max = 12): Swatch[] {
  if (!Array.isArray(list)) return [];
  const out: Swatch[] = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const { name, hex, note } = item as Record<string, unknown>;
    if (typeof name !== 'string' || !name.trim() || !isHex(hex)) continue;
    out.push({ name: name.trim().slice(0, 40), hex: hex.trim().toUpperCase(), note: typeof note === 'string' ? note.trim().slice(0, 80) : undefined });
    if (out.length >= max) break;
  }
  return out;
}

export type ColourAnalysis = NonNullable<PersonalStyleState['colourAnalysis']>;

/** Maakt een AI-antwoord veilig en bruikbaar, of geeft null als het niet klopt. */
export function parseColourAnalysis(raw: unknown, today: string): ColourAnalysis | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const undertone = r.undertone === 'warm' || r.undertone === 'koel' || r.undertone === 'neutraal' ? r.undertone : null;
  const contrast = r.contrast === 'laag' || r.contrast === 'midden' || r.contrast === 'hoog' ? r.contrast : null;
  const season = typeof r.season === 'string' ? r.season.trim().slice(0, 40) : '';
  const best = cleanSwatches(r.bestColours);
  if (!undertone || !contrast || !season || best.length < 4) return null;
  const confidence = r.confidence === 'laag' || r.confidence === 'midden' || r.confidence === 'hoog' ? r.confidence : 'midden';
  return {
    date: today,
    season,
    undertone,
    contrast,
    confidence,
    summary: typeof r.summary === 'string' ? r.summary.trim().slice(0, 400) : '',
    bestColours: best,
    neutrals: cleanSwatches(r.neutrals, 6),
    avoidColours: cleanSwatches(r.avoidColours, 6),
    metals: typeof r.metals === 'string' ? r.metals.trim().slice(0, 80) : '',
    photoTips: Array.isArray(r.photoTips) ? r.photoTips.filter((t): t is string => typeof t === 'string').slice(0, 3).map((t) => t.slice(0, 160)) : [],
  };
}

/** Kleuren voor de spiekbrief: jouw goedgekeurde kleurencheck, anders je stijlprofiel. */
export function paletteForCheatSheet(
  style: PersonalStyleState,
  profileColours: { name: string; hex: string; role: string }[],
  profileAvoid: string[],
): { best: Swatch[]; neutrals: Swatch[]; avoid: Swatch[]; avoidText: string[]; fromCheck: boolean } {
  const a = style.colourAnalysis;
  if (a) {
    return { best: a.bestColours, neutrals: a.neutrals, avoid: a.avoidColours, avoidText: [], fromCheck: true };
  }
  const swatches = profileColours.filter((c) => isHex(c.hex)).map((c) => ({ name: c.name, hex: c.hex.toUpperCase(), note: c.role }));
  const neutralWords = /ivoor|crème|creme|zand|camel|zwart|bruin|navy|nachtblauw/i;
  return {
    best: swatches.filter((s) => !neutralWords.test(s.name)),
    neutrals: swatches.filter((s) => neutralWords.test(s.name)),
    avoid: [],
    avoidText: profileAvoid,
    fromCheck: false,
  };
}

export function formatDateNl(iso: string): string {
  const months = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return iso;
  return `${d} ${months[m - 1]} ${y}`;
}

// ---------------------------------------------------------------------------
// Gezichtsvorm & schmink (face shaping)
// ---------------------------------------------------------------------------

export type FaceShapeCode = 'oval' | 'round' | 'square' | 'heart' | 'long' | 'diamond';

export interface FaceGuide {
  code: FaceShapeCode;
  name: string;
  looksLike: string;
  goal: string;
  contour: string;
  blush: string;
  highlight: string;
  extra?: string;
}

export const FACE_GUIDES: Record<FaceShapeCode, FaceGuide> = {
  oval: {
    code: 'oval',
    name: 'Ovaal',
    looksLike: 'Iets langer dan breed, met zachte ronde lijnen. Je kaak is wat smaller dan je jukbeenderen.',
    goal: 'Je hoeft niets te corrigeren. Alleen wat diepte en gloed toevoegen.',
    contour: 'Licht, net onder je jukbeen, van je oor naar halverwege je wang.',
    blush: 'Op de bolletjes van je wangen, zacht uitgeveegd naar je slaap.',
    highlight: 'Boven op je jukbeen, op je neusrug en een tikje op je kin.',
  },
  round: {
    code: 'round',
    name: 'Rond',
    looksLike: 'Even lang als breed, met volle wangen en een ronde kin zonder hoeken.',
    goal: 'Je gezicht wat langer en smaller laten lijken.',
    contour: 'Schuin onder je jukbeen richting je mondhoek, en langs de zijkant van je voorhoofd.',
    blush: 'Iets boven de bolletjes, schuin omhoog naar je slaap geveegd.',
    highlight: 'Midden op je voorhoofd, je neusrug en je kin: een verticale lijn.',
  },
  square: {
    code: 'square',
    name: 'Vierkant',
    looksLike: 'Breed voorhoofd en een brede, hoekige kaak. Bijna even breed als lang.',
    goal: 'De hoeken van je kaak en voorhoofd zachter maken.',
    contour: 'Op de hoeken van je kaak en aan je slapen, goed uitgeveegd.',
    blush: 'Rond op de bolletjes van je wangen, zacht en niet te hoog.',
    highlight: 'Midden op je voorhoofd en je kin.',
  },
  heart: {
    code: 'heart',
    name: 'Hart',
    looksLike: 'Breed voorhoofd en jukbeenderen, smaller naar een spitse kin.',
    goal: 'Je voorhoofd wat smaller laten lijken en je onderste helft wat voller.',
    contour: 'Aan je slapen en de zijkant van je voorhoofd, en een tikje op de punt van je kin.',
    blush: 'Iets lager op je wang, horizontaal richting je oor.',
    highlight: 'Onder je ogen en in het midden van je kin wat breder.',
  },
  long: {
    code: 'long',
    name: 'Lang',
    looksLike: 'Duidelijk langer dan breed. Voorhoofd, wangen en kaak zijn ongeveer even breed.',
    goal: 'Je gezicht wat korter en breder laten lijken.',
    contour: 'Langs je haarlijn bovenaan en onder je kin, horizontaal.',
    blush: 'Horizontaal over de bolletjes, richting je oor (niet omhoog).',
    highlight: 'Horizontaal boven op je jukbeenderen.',
  },
  diamond: {
    code: 'diamond',
    name: 'Diamant',
    looksLike: 'Smal voorhoofd en smalle kin, met brede, hoge jukbeenderen.',
    goal: 'Je voorhoofd en kin wat breder laten lijken, je jukbeen zachter.',
    contour: 'Net onder het breedste punt van je jukbeen, licht.',
    blush: 'Op de bolletjes, rond en richting het midden van je gezicht.',
    highlight: 'Midden op je voorhoofd en op je kin.',
  },
};

export function isFaceShapeCode(value: unknown): value is FaceShapeCode {
  return typeof value === 'string' && value in FACE_GUIDES;
}

/** Algemene make-up kleurtips op basis van je ondertoon (uit je kleurencheck). */
export function makeupColourTips(undertone?: 'warm' | 'koel' | 'neutraal'): string[] {
  if (undertone === 'warm') {
    return ['Blush in perzik, koraal of terracotta.', 'Contour in een warm bruin (niet grijzig).', 'Highlighter met een gouden glans.', 'Lippen: warm rood, roestbruin of nude met perzik.'];
  }
  if (undertone === 'koel') {
    return ['Blush in roze, framboos of bes.', 'Contour in een koel taupe-bruin.', 'Highlighter met een parel- of zilverglans.', 'Lippen: blauwrood, bes of rozig nude.'];
  }
  if (undertone === 'neutraal') {
    return ['Blush in zacht rozenhout of oudroze.', 'Contour in een neutraal bruin.', 'Highlighter in champagne.', 'Lippen: rozenhout, zacht rood of nude.'];
  }
  return ['Twijfel je over kleuren? Doe eerst de kleurencheck, dan zeg ik welke blush en lippenstift bij je ondertoon passen.'];
}
