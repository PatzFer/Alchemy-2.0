
export interface CelestialEvent {
  type: 'astronomical' | 'astrological';
  title: string;
  astronomicalFact: string;
  optionalAstrologicalNote?: string;
  isProminent: boolean;
}

// Synodic lunar cycle duration in days
const SYNODIC_MONTH = 29.53058867;
// Known astronomical reference New Moon: 2024-01-11 11:57 UTC
const REF_NEW_MOON_UTC = new Date(Date.UTC(2024, 0, 11, 11, 57, 0)).getTime();

export function getAstronomicalMoonPhase(date: Date = new Date()): {
  phaseFraction: number; // 0 to 1
  phaseNameNl: string;
  phaseNameEn: string;
  illuminationPct: number;
  daysIntoCycle: number;
} {
  const diffDays = (date.getTime() - REF_NEW_MOON_UTC) / (1000 * 60 * 60 * 24);
  const daysIntoCycle = ((diffDays % SYNODIC_MONTH) + SYNODIC_MONTH) % SYNODIC_MONTH;
  const phaseFraction = daysIntoCycle / SYNODIC_MONTH;
  const illuminationPct = Math.round(((1 - Math.cos(phaseFraction * 2 * Math.PI)) / 2) * 100);

  let phaseNameNl = 'Wassende Maan';
  let phaseNameEn = 'Waxing Moon';

  if (daysIntoCycle < 1.3 || daysIntoCycle > 28.2) {
    phaseNameNl = 'Nieuwe Maan';
    phaseNameEn = 'New Moon';
  } else if (daysIntoCycle >= 1.3 && daysIntoCycle < 6.4) {
    phaseNameNl = 'Wassende Sikkel';
    phaseNameEn = 'Waxing Crescent';
  } else if (daysIntoCycle >= 6.4 && daysIntoCycle <= 8.4) {
    phaseNameNl = 'Eerste Kwartier';
    phaseNameEn = 'First Quarter';
  } else if (daysIntoCycle > 8.4 && daysIntoCycle < 13.5) {
    phaseNameNl = 'Wassende Maan';
    phaseNameEn = 'Waxing Gibbous';
  } else if (daysIntoCycle >= 13.5 && daysIntoCycle <= 16.0) {
    phaseNameNl = 'Volle Maan';
    phaseNameEn = 'Full Moon';
  } else if (daysIntoCycle > 16.0 && daysIntoCycle < 21.0) {
    phaseNameNl = 'Afnemende Maan';
    phaseNameEn = 'Waning Gibbous';
  } else if (daysIntoCycle >= 21.0 && daysIntoCycle <= 23.0) {
    phaseNameNl = 'Laatste Kwartier';
    phaseNameEn = 'Last Quarter';
  } else {
    phaseNameNl = 'Afnemende Sikkel';
    phaseNameEn = 'Waning Crescent';
  }

  return {
    phaseFraction,
    phaseNameNl,
    phaseNameEn,
    illuminationPct,
    daysIntoCycle,
  };
}
