import test from 'node:test';
import assert from 'node:assert/strict';
import type { BodyMeasurementEntry, PersonalStyleState } from '../types';
import {
  SHAPE_GUIDES,
  SILHOUETTES,
  colourCheckDue,
  confirmShape,
  paletteForCheatSheet,
  parseColourAnalysis,
  petiteTips,
  resolveShape,
  shapeNotice,
  formatDateNl,
} from './styleGuide';

const baseStyle: PersonalStyleState = {
  colorPalette: [],
  preferredSilhouettes: [],
  dislikedStyles: [],
  measurementsNotes: '',
  occasions: [],
};

const pearMeasure: BodyMeasurementEntry = { id: 'm1', date: '2026-12-01', unit: 'cm', chest: 88, waist: 68, hip: 102 };
const hourglassMeasure: BodyMeasurementEntry = { id: 'm2', date: '2026-12-20', unit: 'cm', chest: 96, waist: 70, hip: 98 };

test('every shape guide refers only to known silhouettes', () => {
  for (const guide of Object.values(SHAPE_GUIDES)) {
    for (const id of [...guide.good, ...guide.lessGood]) assert.ok(SILHOUETTES[id], `${guide.code} → ${id}`);
    const overlap = guide.good.filter((id) => guide.lessGood.includes(id));
    assert.deepEqual(overlap, [], `${guide.code} has a silhouette in both lists`);
  }
});

test('petite tips only below 1.60 m', () => {
  assert.ok(petiteTips(157).length > 0);
  assert.equal(petiteTips(165).length, 0);
  assert.equal(petiteTips(undefined).length, 0);
});

test('resolveShape: saved first, then measured, then profile estimate', () => {
  assert.equal(resolveShape({ ...baseStyle, bodyShape: 'hourglass' }, pearMeasure).source, 'saved');
  const measured = resolveShape(baseStyle, pearMeasure);
  assert.equal(measured.source, 'measured');
  assert.equal(measured.code, 'pear');
  const profile = resolveShape(baseStyle, undefined);
  assert.equal(profile.source, 'profile');
  assert.equal(profile.code, 'pear');
});

test('shapeNotice asks to confirm the first measured shape', () => {
  const n = shapeNotice(baseStyle, pearMeasure, 64);
  assert.equal(n?.kind, 'confirm_first');
});

test('shapeNotice proposes a change when measurements differ, and respects dismissal', () => {
  const style = { ...baseStyle, bodyShape: 'pear', bodyShapeConfirmedAt: '2026-12-01' };
  const n = shapeNotice(style, hourglassMeasure, 64);
  assert.equal(n?.kind, 'changed');
  assert.equal(shapeNotice({ ...style, shapeNoticeDismissedFor: '2026-12-20' }, hourglassMeasure, 64), null);
});

test('shapeNotice stays quiet when shape still matches', () => {
  const style = { ...baseStyle, bodyShape: 'pear', bodyShapeConfirmedAt: '2026-12-01', bodyShapeBasisWeightKg: 64 };
  assert.equal(shapeNotice(style, pearMeasure, 65), null);
});

test('shapeNotice asks to remeasure after a big weight change without new measurements', () => {
  const style = { ...baseStyle, bodyShape: 'pear', bodyShapeConfirmedAt: '2026-12-01', bodyShapeBasisWeightKg: 64 };
  const n = shapeNotice(style, pearMeasure, 60.5);
  assert.equal(n?.kind, 'remeasure');
  if (n?.kind === 'remeasure') assert.equal(n.weightDeltaKg, -3.5);
  assert.match(n!.message, /-3,5 kg/);
  // new measurement after confirming → no remeasure nag
  const later = { ...pearMeasure, date: '2026-12-15' };
  assert.equal(shapeNotice(style, later, 60.5), null);
});

test('confirmShape stores date and weight and clears dismissals', () => {
  const s = confirmShape({ ...baseStyle, shapeNoticeDismissedFor: 'x' }, 'hourglass', '2026-12-21', 63);
  assert.equal(s.bodyShape, 'hourglass');
  assert.equal(s.bodyShapeConfirmedAt, '2026-12-21');
  assert.equal(s.bodyShapeBasisWeightKg, 63);
  assert.equal(s.shapeNoticeDismissedFor, undefined);
});

test('colourCheckDue without analysis or after half a year', () => {
  assert.equal(colourCheckDue(baseStyle, '2026-12-21'), true);
  const a = parseColourAnalysis(validAnalysis, '2026-10-01')!;
  assert.equal(colourCheckDue({ ...baseStyle, colourAnalysis: a }, '2026-12-21'), false);
  assert.equal(colourCheckDue({ ...baseStyle, colourAnalysis: a }, '2027-04-15'), true);
});

const validAnalysis = {
  season: 'Warme herfst',
  undertone: 'warm',
  contrast: 'midden',
  confidence: 'hoog',
  summary: 'Warme, zachte tinten staan je goed.',
  bestColours: [
    { name: 'Olijf', hex: '#556B2F' },
    { name: 'Terracotta', hex: '#b85d38' },
    { name: 'Bordeaux', hex: '#6A1B29' },
    { name: 'Petrol', hex: '#1D5D6B' },
    { name: 'Kapot', hex: 'red' },
  ],
  neutrals: [{ name: 'Crème', hex: '#FAF6EE' }],
  avoidColours: [{ name: 'IJsroze', hex: '#F4D6E4' }],
  metals: 'Goud',
  photoTips: ['Neem de foto bij daglicht aan een raam.'],
};

test('parseColourAnalysis keeps valid swatches and rejects junk', () => {
  const a = parseColourAnalysis(validAnalysis, '2026-12-21');
  assert.ok(a);
  assert.equal(a!.bestColours.length, 4);
  assert.equal(a!.bestColours[1].hex, '#B85D38');
  assert.equal(parseColourAnalysis({ ...validAnalysis, undertone: 'paars' }, '2026-12-21'), null);
  assert.equal(parseColourAnalysis({ ...validAnalysis, bestColours: [] }, '2026-12-21'), null);
  assert.equal(parseColourAnalysis('nope', '2026-12-21'), null);
});

test('paletteForCheatSheet prefers approved colour check over profile', () => {
  const profile = [
    { name: 'Warm Ivoor / Crème', hex: '#FAF6EE', role: 'Basis' },
    { name: 'Olijf', hex: '#556B2F', role: 'Accent' },
  ];
  const fromProfile = paletteForCheatSheet(baseStyle, profile, ['Neon']);
  assert.equal(fromProfile.fromCheck, false);
  assert.equal(fromProfile.neutrals.length, 1);
  assert.equal(fromProfile.best.length, 1);
  assert.deepEqual(fromProfile.avoidText, ['Neon']);
  const a = parseColourAnalysis(validAnalysis, '2026-12-21')!;
  assert.equal(paletteForCheatSheet({ ...baseStyle, colourAnalysis: a }, profile, []).fromCheck, true);
});

test('formatDateNl', () => {
  assert.equal(formatDateNl('2026-12-21'), '21 december 2026');
});

import { FACE_GUIDES, isFaceShapeCode, makeupColourTips } from './styleGuide';

test('face guides are complete and codes are recognised', () => {
  for (const [code, g] of Object.entries(FACE_GUIDES)) {
    assert.equal(g.code, code);
    assert.ok(g.contour && g.blush && g.highlight && g.looksLike);
    assert.ok(isFaceShapeCode(code));
  }
  assert.equal(isFaceShapeCode('triangle'), false);
});

test('makeup colour tips follow undertone', () => {
  assert.match(makeupColourTips('warm').join(' '), /perzik/);
  assert.match(makeupColourTips('koel').join(' '), /framboos/);
  assert.match(makeupColourTips(undefined).join(' '), /kleurencheck/);
});
