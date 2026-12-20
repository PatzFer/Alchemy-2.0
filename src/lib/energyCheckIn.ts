import { EnergyLevel } from '../types';

export const ENERGY_OPTIONS: { id: EnergyLevel; emoji: string; label: string }[] = [
  { id: 'very_low', emoji: '😴', label: 'Zeer laag' },
  { id: 'low', emoji: '🌿', label: 'Laag' },
  { id: 'normal', emoji: '🙂', label: 'Normaal' },
  { id: 'good', emoji: '✨', label: 'Goed' },
  { id: 'high', emoji: '⚡', label: 'Hoog' },
];

export const isLowEnergy = (energy?: EnergyLevel) => energy === 'very_low' || energy === 'low';

export const energyLabel = (energy?: EnergyLevel) =>
  ENERGY_OPTIONS.find((o) => o.id === energy)?.label.toLowerCase();

/** Next calendar day (YYYY-MM-DD) after the given local date. */
export function nextLocalDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const next = new Date(y, m - 1, d + 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`;
}
