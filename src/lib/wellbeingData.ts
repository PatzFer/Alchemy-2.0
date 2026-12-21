import {
  WellbeingState,
  MovementSession,
  ProgressLog,
  EnergyLevel,
} from '../types';

export const EMPTY_WELLBEING_STATE: WellbeingState = {
  preferences: {
    allowWellbeingDataToAI: false,
    preferredWeightUnit: 'kg',
    preferredMeasurementUnit: 'cm',
    foodPreferences: {
      dietaryStyle: '',
      exclusions: [],
      partnerSharedDinnerDays: [],
      quickPrepWeekdaysMaxMinutes: 30,
      pantryStaples: [],
      cycleSyncNutrition: false,
    },
    movementPreferences: {
      preferredTypes: [],
      typicalSessionMinutes: 30,
      preferredTimeOfDay: 'morning',
      listenToCycleEnergy: true,
    },
  },
  progressLogs: [],
  photos: [],
  goals: [],
  milestones: [],
  checkInConfigs: [],
  movementHistory: [],
  currentWeeklyMovement: {
    weekStarting: new Date().toISOString().split('T')[0],
    targetWeeklySessions: 3,
    focusTheme: '',
    sessions: [],
  },
  weeklyMenu: {
    id: 'wm-empty',
    weekStarting: new Date().toISOString().split('T')[0],
    preferencesApplied: {
      dietaryNotes: '',
      exclusions: [],
      antiInflammatoryFocus: false,
      cycleSyncEnabled: false,
    },
    days: [],
  },
  shoppingList: [],
  waterTracker: {
    bottleVolumeMl: 750,
    defaultTargetBottles: 4,
    history: [],
  },
  bodyMeasurementHistory: [],
  weeklyBodyCheckReminder: {
    enabled: true,
    dayOfWeek: 'sunday',
    preferredTime: '09:00',
    snoozedUntil: null,
  },
};

/**
 * AI Progress Pattern Interpreter
 * Separates recorded facts from subjective interpretation
 */
export function interpretProgressTrends(logs: ProgressLog[]): {
  recordedFacts: string[];
  patterns: string[];
  guidance: string;
} {
  if (!logs || logs.length === 0) {
    return {
      recordedFacts: ['Nog geen metingen genoteerd.'],
      patterns: ['Begin met een eerste meting wanneer je er klaar voor bent.'],
      guidance: 'Je metingen blijven privé, alleen voor jou.',
    };
  }

  const sorted = [...logs].sort((a, b) => a.date.localeCompare(b.date));
  const facts: string[] = [];
  const patterns: string[] = [];

  const first = sorted[0];
  const latest = sorted[sorted.length - 1];

  if (first.weightKg && latest.weightKg) {
    const diff = Number((latest.weightKg - first.weightKg).toFixed(1));
    facts.push(
      `Latest recorded weight is ${latest.weightKg} kg (overall span variance: ${diff > 0 ? `+${diff}` : `${diff}`} kg across ${sorted.length} records).`
    );
    if (Math.abs(diff) < 1.0) {
      patterns.push('Metabolic and fluid weight display consistent equilibrium without volatile swings.');
    } else if (diff < 0) {
      patterns.push('Gentle progressive downward trend observed alongside stable strength reports.');
    } else {
      patterns.push('Elevated measurements align with strength progression or natural phase fluid balance.');
    }
  }

  if (latest.measurements?.waistCm && first.measurements?.waistCm) {
    const waistDiff = Number((latest.measurements.waistCm - first.measurements.waistCm).toFixed(1));
    facts.push(`Waist measurement moved from ${first.measurements.waistCm} cm to ${latest.measurements.waistCm} cm (${waistDiff > 0 ? `+${waistDiff}` : waistDiff} cm).`);
    if (waistDiff < 0) {
      patterns.push('Core contour indicates reduced digestive bloating and improved postural tone.');
    }
  }

  if (latest.composition?.muscleMassPercentage) {
    facts.push(`Recorded muscle mass proportion: ${latest.composition.muscleMassPercentage}%.`);
  }

  return {
    recordedFacts: facts.length > 0 ? facts : ['Observations recorded across designated dates.'],
    patterns: patterns.length > 0 ? patterns : ['Regular movement supports nervous system vitality and muscle tone.'],
    guidance: 'Recorded facts represent objective empirical inputs. Interpretations offer lifestyle context only and never constitute medical advice.',
  };
}

/**
 * Adapt Workout Function
 * Adapts today's workout when available time or energy changes
 */
export function adaptMovementSession(
  session: MovementSession,
  availableMins: number,
  energy: EnergyLevel
): MovementSession {
  const adapted = JSON.parse(JSON.stringify(session)) as MovementSession;
  adapted.plannedDurationMins = availableMins;

  if (availableMins <= 15) {
    adapted.title = `Express Core & Posture Reset (${availableMins}m)`;
    adapted.exercises = [
      { name: 'Diaphragmatic breath & spine articulation', durationMins: 3 },
      { name: 'Gentle bird-dog & glute bridge flow', sets: 2, reps: '8' },
      { name: 'Child pose with lateral side stretch', durationMins: 4 },
    ];
    adapted.adaptationReason = `Adapted to compact ${availableMins}-minute window to honor tight schedule without skipping grounding movement.`;
  } else if (energy === 'very_low' || energy === 'low') {
    adapted.title = `Restorative Mobility & Gentle Stretch (${availableMins}m)`;
    adapted.intensity = 'gentle';
    adapted.exercises = [
      { name: 'Supported heart opener with bolster', durationMins: 5 },
      { name: 'Pelvic clocks & gentle windshield-wiper legs', durationMins: 8 },
      { name: 'Supine spinal twist with slow exhales', durationMins: 7 },
    ];
    adapted.adaptationReason = 'Softened intensity to honor reported low energy, preserving restorative parasympathetic tone.';
  } else if (availableMins >= 40) {
    adapted.title = `Deep Full-Body Strength & Flow (${availableMins}m)`;
    adapted.intensity = 'energizing';
    adapted.adaptationReason = 'Expanded workout to take advantage of high available time buffer.';
  }

  return adapted;
}
