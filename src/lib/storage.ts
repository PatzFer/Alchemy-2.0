import type { DailyRitual } from './dailyRitual';
import { wellbeingGoalsToGoals } from './goalTracking';
import type { WeekReview } from './weekReview';
import { upgradeFoodProfileTaste } from './foodTaste';
import { withMindfulDefaults } from './pushPlanner';
import {
  Task,
  Goal,
  Idea,
  Project,
  CalendarEvent,
  LifeProfile,
  MemoryItem,
  ContentPlan,
  AssistantMessage,
  PersonalStyleState,
  NutritionState,
  CycleProfile,
  DailyCheckIn,
  DailyIntention,
  NotificationSettings,
  SmartNotification,
  ProactiveSuggestion,
  WellbeingState,
  FoundationData,
  MarilunaAdminState,
  MarilunaMetricsState,
  MarilunaOffering,
  MarilunaClient,
  IntegrationsState,
  BrainState,
  MarilunaCompass,
  MarilunaEnergyState,
} from '../types';
import { normalizeEnergyState } from './marilunaEnergy';
import { DEFAULT_NOTIFICATION_SETTINGS } from './notificationEngine';
import { EMPTY_WELLBEING_STATE } from './wellbeingData';
import { DEFAULT_FOUNDATION_DATA } from './foundationDefaults';
import { DEFAULT_BRAIN_STATE } from './brain/types';

const STORAGE_KEY = 'pm_alchemy_os_data_v1';
const LEGACY_STORAGE_KEY = 'mariluna_os_data_v1';

export const DEFAULT_INTEGRATIONS_STATE: IntegrationsState = {
  calendar: {
    status: 'not_connected',
    accountEmail: undefined,
    lastSync: undefined,
    readOnly: true,
    syncedEventsCount: 0,
    isPatriciaOnlySchedule: true,
  },
  gmail: {
    status: 'not_connected',
    accountEmail: undefined,
    lastSync: undefined,
    readOnly: true,
    businessOnly: true,
    syncedThreadsCount: 0,
    messages: [],
  },
  healthConnect: {
    status: 'unavailable',
    platform: typeof window !== 'undefined' && typeof navigator !== 'undefined' && navigator.userAgent.includes('Android') ? 'android' : 'web',
    isStepsOnly: true,
    isPrivateOnly: true,
    stepsToday: undefined,
  },
  instagram: {
    status: 'not_connected',
    accountUsername: undefined,
    accountType: 'business',
    posts: [],
  },
  pushNotifications: {
    enabled: true,
    permission: typeof window !== 'undefined' && 'Notification' in window ? (Notification.permission as 'default' | 'granted' | 'denied') : 'default',
  },
};

export interface AppState {
  tasks: Task[];
  goals: Goal[];
  ideas: Idea[];
  projects: Project[];
  calendarEvents: CalendarEvent[];
  lifeProfile: LifeProfile;
  memories: MemoryItem[];
  contentPlan: ContentPlan;
  chatHistory: AssistantMessage[];
  personalStyle: PersonalStyleState;
  nutrition: NutritionState;
  cycleProfile: CycleProfile;
  dailyCheckIns: DailyCheckIn[];
  intentions?: DailyIntention[];
  /** Zondagse terugblikken (Privé), nieuwste eerst. */
  weekReviews?: WeekReview[];
  /** Kladblok (Privé): vrij schrijven. */
  notebook?: import('./notebook').NotebookPage[];
  /** Slimme herinneringen (belasting, kwartaal, kleerkast): wat je ermee deed. */
  lifeReminders?: import('./lifeReminders').LifeReminderState;
  dailyRituals?: DailyRitual[];
  wellbeing: WellbeingState;
  notificationSettings: NotificationSettings;
  notifications: SmartNotification[];
  proactiveSuggestions: ProactiveSuggestion[];
  isSampleData: boolean;
  foundation: FoundationData;
  setupStatus: 'not_started' | 'in_progress' | 'skipped' | 'completed';
  marilunaAdmin?: MarilunaAdminState;
  marilunaMetrics?: MarilunaMetricsState;
  marilunaOfferings?: MarilunaOffering[];
  marilunaClients?: MarilunaClient[];
  /** Mariluna-kompas: antwoorden en kaart. */
  marilunaCompass?: MarilunaCompass;
  /** Energie-check per beurs, sessie, product. */
  marilunaEnergy?: MarilunaEnergyState;
  integrations: IntegrationsState;
  brain?: BrainState;
}


export const INITIAL_STATE: AppState = {
  isSampleData: false,
  setupStatus: 'not_started',
  foundation: DEFAULT_FOUNDATION_DATA,
  tasks: [],
  goals: [],
  ideas: [],
  projects: [],
  calendarEvents: [],
  lifeProfile: {
    workingDays: [],
    workingHoursStart: '09:00',
    workingHoursEnd: '17:00',
    commuteTimeMinutes: 0,
    routines: [],
    commitments: [],
    preferences: {
      energyPeak: 'morning',
      protectEvenings: true,
      maxHighPriorityTasksPerDay: 3,
      bufferTimeBetweenTasksMinutes: 15,
      unhurriedMorningRitual: true,
    },
  },
  memories: [],
  contentPlan: {
    quarterTheme: '',
    monthlyTheme: '',
    pillars: [],
    monthlyTargetCount: 0,
    posts: [],
  },
  chatHistory: [],
  personalStyle: {
    colorPalette: [],
    preferredSilhouettes: [],
    dislikedStyles: [],
    measurementsNotes: '',
    occasions: [],
  },
  nutrition: {
    dietaryNotes: '',
    dislikes: [],
    partnerSharedDinners: [],
    cookingTimeAvailableWeekdays: 30,
    inventory: [],
    shoppingList: [],
    feedbackHistory: [],
    mealHistory: [],
    pastWeeklyPlans: [],
  },
  cycleProfile: {
    lastPeriodStartDate: '',
    averageCycleLength: 28,
    averagePeriodLength: 5,
    history: [],
    trackingEnabled: false,
    privacyLocked: true,
    lastUpdated: new Date().toISOString(),
  },
  dailyCheckIns: [],
  intentions: [],
  wellbeing: EMPTY_WELLBEING_STATE,
  notificationSettings: DEFAULT_NOTIFICATION_SETTINGS,
  notifications: [],
  proactiveSuggestions: [],
  marilunaAdmin: {
    items: [],
    expenses: [],
    invoices: [],
    deadlines: [],
  },
  marilunaMetrics: {
    metrics: [],
    records: [],
  },
  marilunaOfferings: [],
  marilunaClients: [],
  integrations: DEFAULT_INTEGRATIONS_STATE,
  brain: DEFAULT_BRAIN_STATE,
};

export function loadState(): AppState {
  if (typeof window === 'undefined') return INITIAL_STATE;
  let raw: string | null = null;
  let sourceKey = STORAGE_KEY;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      raw = localStorage.getItem(LEGACY_STORAGE_KEY);
      sourceKey = LEGACY_STORAGE_KEY;
    }
    if (!raw) return INITIAL_STATE;
    const parsed = JSON.parse(raw);

    const foundation: FoundationData = {
      ...DEFAULT_FOUNDATION_DATA,
      ...(parsed.foundation || {}),
      patzIdentity: { ...DEFAULT_FOUNDATION_DATA.patzIdentity, ...(parsed.foundation?.patzIdentity || {}) },
      astrology: { ...DEFAULT_FOUNDATION_DATA.astrology, ...(parsed.foundation?.astrology || {}) },
      communication: { ...DEFAULT_FOUNDATION_DATA.communication, ...(parsed.foundation?.communication || {}) },
      lifeWork: { ...DEFAULT_FOUNDATION_DATA.lifeWork, ...(parsed.foundation?.lifeWork || {}) },
      planning: { ...DEFAULT_FOUNDATION_DATA.planning, ...(parsed.foundation?.planning || {}) },
      foodProfile: upgradeFoodProfileTaste(
        parsed.foundation?.foodProfile,
        { ...DEFAULT_FOUNDATION_DATA.foodProfile, ...(parsed.foundation?.foodProfile || {}) }
      ),
      personalStyling: {
        ...DEFAULT_FOUNDATION_DATA.personalStyling,
        ...(parsed.foundation?.personalStyling || {}),
        bodyProportionsProfile: {
          ...DEFAULT_FOUNDATION_DATA.personalStyling.bodyProportionsProfile,
          ...(parsed.foundation?.personalStyling?.bodyProportionsProfile || {}),
        },
        styleDNA: {
          ...DEFAULT_FOUNDATION_DATA.personalStyling.styleDNA,
          ...(parsed.foundation?.personalStyling?.styleDNA || {}),
        },
        sensualityDNA: {
          ...DEFAULT_FOUNDATION_DATA.personalStyling.sensualityDNA,
          ...(parsed.foundation?.personalStyling?.sensualityDNA || {}),
        },
        colourDNA: {
          ...DEFAULT_FOUNDATION_DATA.personalStyling.colourDNA,
          ...(parsed.foundation?.personalStyling?.colourDNA || {}),
        },
        hairDNA: {
          ...DEFAULT_FOUNDATION_DATA.personalStyling.hairDNA,
          ...(parsed.foundation?.personalStyling?.hairDNA || {}),
        },
        accessoryDNA: {
          ...DEFAULT_FOUNDATION_DATA.personalStyling.accessoryDNA,
          ...(parsed.foundation?.personalStyling?.accessoryDNA || {}),
        },
        learnedFeedback: parsed.foundation?.personalStyling?.learnedFeedback || DEFAULT_FOUNDATION_DATA.personalStyling.learnedFeedback || [],
        recentEvaluations: parsed.foundation?.personalStyling?.recentEvaluations || DEFAULT_FOUNDATION_DATA.personalStyling.recentEvaluations || [],
      },
      aboutYou: { ...DEFAULT_FOUNDATION_DATA.aboutYou, ...(parsed.foundation?.aboutYou || {}) },
      yourLife: { ...DEFAULT_FOUNDATION_DATA.yourLife, ...(parsed.foundation?.yourLife || {}) },
      work: { ...DEFAULT_FOUNDATION_DATA.work, ...(parsed.foundation?.work || {}) },
      goals: { ...DEFAULT_FOUNDATION_DATA.goals, ...(parsed.foundation?.goals || {}) },
      wellbeing: { ...DEFAULT_FOUNDATION_DATA.wellbeing, ...(parsed.foundation?.wellbeing || {}) },
      nutrition: { ...DEFAULT_FOUNDATION_DATA.nutrition, ...(parsed.foundation?.nutrition || {}) },
      cycle: { ...DEFAULT_FOUNDATION_DATA.cycle, ...(parsed.foundation?.cycle || {}) },
      mariluna: { ...DEFAULT_FOUNDATION_DATA.mariluna, ...(parsed.foundation?.mariluna || {}) },
      ai: { ...DEFAULT_FOUNDATION_DATA.ai, ...(parsed.foundation?.ai || {}) },
      notifications: { ...DEFAULT_FOUNDATION_DATA.notifications, ...(parsed.foundation?.notifications || {}) },
    };

    const setupStatus =
      parsed.setupStatus ||
      (foundation.isCompleted ? 'completed' : foundation.isSkipped ? 'skipped' : 'not_started');

    const rawIdeas = parsed.ideas || INITIAL_STATE.ideas || [];
    const ideasMap = new Map<string, Idea>();
    for (const item of rawIdeas) {
      if (!item || !item.id) continue;
      if (!ideasMap.has(item.id)) {
        ideasMap.set(item.id, item);
      } else {
        const existing = ideasMap.get(item.id)!;
        ideasMap.set(item.id, { ...existing, ...item });
      }
    }
    const deduplicatedIdeas = Array.from(ideasMap.values());

    const rawOfferings: MarilunaOffering[] = parsed.marilunaOfferings || [];
    const offeringsMap = new Map<string, MarilunaOffering>();
    for (const item of rawOfferings) {
      if (!item || !item.id) continue;
      if (!offeringsMap.has(item.id)) {
        offeringsMap.set(item.id, item);
      } else {
        const existing = offeringsMap.get(item.id)!;
        offeringsMap.set(item.id, { ...existing, ...item });
      }
    }
    const deduplicatedOfferings = Array.from(offeringsMap.values());

    const rawDailyCheckIns: DailyCheckIn[] = parsed.dailyCheckIns || [];
    const checkInsMap = new Map<string, DailyCheckIn>();
    for (const item of rawDailyCheckIns) {
      if (!item) continue;
      const key = item.id || item.date;
      if (!key) continue;
      if (!checkInsMap.has(key)) {
        checkInsMap.set(key, item);
      } else {
        const existing = checkInsMap.get(key)!;
        checkInsMap.set(key, { ...existing, ...item });
      }
    }
    const deduplicatedCheckIns = Array.from(checkInsMap.values());

    const rawIntentions: DailyIntention[] = parsed.intentions || [];
    const intentionsMap = new Map<string, DailyIntention>();
    for (const item of rawIntentions) {
      if (!item) continue;
      const key = item.id || `${item.date}-${item.realm}`;
      if (!intentionsMap.has(key)) {
        intentionsMap.set(key, item);
      } else {
        const existing = intentionsMap.get(key)!;
        intentionsMap.set(key, { ...existing, ...item });
      }
    }
    const deduplicatedIntentions = Array.from(intentionsMap.values());

    return {
      ...INITIAL_STATE,
      ...parsed,
      ideas: deduplicatedIdeas,
      // Doelen op één plek: oude gezondheidsdoelen worden gewone Privé-doelen.
      goals: [...(Array.isArray(parsed.goals) ? parsed.goals : []), ...wellbeingGoalsToGoals(parsed.wellbeing?.goals, parsed.goals)],
      foundation,
      setupStatus,
      wellbeing: {
        ...EMPTY_WELLBEING_STATE,
        ...(parsed.wellbeing || {}),
        goals: [],
        preferences: {
          ...EMPTY_WELLBEING_STATE.preferences,
          ...(parsed.wellbeing?.preferences || {}),
          foodPreferences: {
            ...EMPTY_WELLBEING_STATE.preferences.foodPreferences,
            ...(parsed.wellbeing?.preferences?.foodPreferences || {}),
          },
          movementPreferences: {
            ...EMPTY_WELLBEING_STATE.preferences.movementPreferences,
            ...(parsed.wellbeing?.preferences?.movementPreferences || {}),
          },
        },
      },
      cycleProfile: { ...INITIAL_STATE.cycleProfile, ...(parsed.cycleProfile || {}) },
      nutrition: {
        ...INITIAL_STATE.nutrition,
        ...(parsed.nutrition || {}),
        inventory: parsed.nutrition?.inventory || [],
        shoppingList: parsed.nutrition?.shoppingList || [],
        feedbackHistory: parsed.nutrition?.feedbackHistory || [],
        mealHistory: parsed.nutrition?.mealHistory || [],
        pastWeeklyPlans: parsed.nutrition?.pastWeeklyPlans || [],
      },
      notificationSettings: withMindfulDefaults({
        ...DEFAULT_NOTIFICATION_SETTINGS,
        ...(INITIAL_STATE.notificationSettings || {}),
        ...(parsed.notificationSettings || {}),
        // Older saves have no version yet: they get the mindful defaults once.
        mindfulDefaultsVersion: parsed.notificationSettings?.mindfulDefaultsVersion,
        categories: {
          ...DEFAULT_NOTIFICATION_SETTINGS.categories,
          ...(INITIAL_STATE.notificationSettings?.categories || {}),
          ...(parsed.notificationSettings?.categories || {}),
        },
      }),
      dailyCheckIns: deduplicatedCheckIns,
      intentions: deduplicatedIntentions,
      // Oude Engelse meldingen van een vorige versie en alles ouder dan 2 weken mogen weg.
      notifications: (Array.isArray(parsed.notifications) ? parsed.notifications : []).filter((n: SmartNotification) =>
        n && !['Daily Synthesis & Space', 'Thoughtful Rescheduling Opportunity'].includes(n.title) &&
        !(n.timestamp && Date.now() - new Date(n.timestamp).getTime() > 14 * 86_400_000)),
      proactiveSuggestions: parsed.proactiveSuggestions || [],
      integrations: {
        calendar: {
          ...DEFAULT_INTEGRATIONS_STATE.calendar,
          ...(parsed.integrations?.calendar || {}),
        },
        gmail: {
          ...DEFAULT_INTEGRATIONS_STATE.gmail,
          ...(parsed.integrations?.gmail || {}),
        },
        healthConnect: {
          ...DEFAULT_INTEGRATIONS_STATE.healthConnect,
          ...(parsed.integrations?.healthConnect || {}),
          // Alleen de echte koppeling via het Alchemy Gezondheid-appje telt als verbonden;
          // een oude Google Fit-status niet.
          status: parsed.integrations?.healthConnect?.nativeSync ? parsed.integrations.healthConnect.status : 'unavailable',
          error: parsed.integrations?.healthConnect?.nativeSync ? undefined : parsed.integrations?.healthConnect?.error,
        },
        instagram: {
          ...DEFAULT_INTEGRATIONS_STATE.instagram,
          ...(parsed.integrations?.instagram || {}),
        },
        pushNotifications: {
          ...DEFAULT_INTEGRATIONS_STATE.pushNotifications,
          ...(parsed.integrations?.pushNotifications || {}),
        },
      },
      marilunaClients: parsed.marilunaClients || [],
      marilunaEnergy: parsed.marilunaEnergy ? normalizeEnergyState(parsed.marilunaEnergy) : undefined,
      marilunaCompass: parsed.marilunaCompass && typeof parsed.marilunaCompass === 'object' && parsed.marilunaCompass.answers ? parsed.marilunaCompass : undefined,
      marilunaAdmin: {
        items: parsed.marilunaAdmin?.items || [],
        expenses: parsed.marilunaAdmin?.expenses || [],
        invoices: parsed.marilunaAdmin?.invoices || [],
        deadlines: parsed.marilunaAdmin?.deadlines || [],
      },
      marilunaMetrics: {
        metrics: parsed.marilunaMetrics?.metrics || [],
        records: parsed.marilunaMetrics?.records || [],
      },
      marilunaOfferings: deduplicatedOfferings,
      brain: parsed.brain ? { ...DEFAULT_BRAIN_STATE, ...parsed.brain } : DEFAULT_BRAIN_STATE,
      weekReviews: Array.isArray(parsed.weekReviews) ? parsed.weekReviews : [],
      notebook: Array.isArray(parsed.notebook) ? parsed.notebook : [],
      dailyRituals: Array.isArray(parsed.dailyRituals) ? parsed.dailyRituals : [],
      lifeReminders: parsed.lifeReminders && typeof parsed.lifeReminders === 'object' ? parsed.lifeReminders : {},
    };
  } catch (err) {
    // Preserve the original payload before the app's autosave can replace it with defaults.
    if (raw && typeof window !== 'undefined') {
      try {
        const recoveryKey = `${sourceKey}_recovery_${new Date().toISOString().replace(/[:.]/g, '-')}`;
        if (!localStorage.getItem(recoveryKey)) localStorage.setItem(recoveryKey, raw);
      } catch (backupError) {
        console.error('Could not preserve the unreadable Alchemy data payload:', backupError);
      }
    }
    console.error('Failed to load state from localStorage; original payload preserved when possible:', err);
    return INITIAL_STATE;
  }
}

function isPersistableAlchemyState(value: unknown): value is AppState {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const state = value as Record<string, unknown>;
  const requiredArrays = [
    'tasks', 'goals', 'ideas', 'projects', 'calendarEvents', 'memories',
    'dailyCheckIns', 'notifications', 'proactiveSuggestions', 'chatHistory',
  ];
  const requiredObjects = [
    'lifeProfile', 'contentPlan', 'personalStyle', 'nutrition', 'cycleProfile',
    'wellbeing', 'notificationSettings', 'foundation', 'integrations',
  ];
  if (!requiredArrays.every((key) => Array.isArray(state[key]))) return false;
  if (!requiredObjects.every((key) =>
    state[key] !== null && typeof state[key] === 'object' && !Array.isArray(state[key])
  )) return false;
  if (typeof state.isSampleData !== 'boolean' ||
      !['not_started', 'in_progress', 'skipped', 'completed'].includes(String(state.setupStatus))) return false;

  const foundation = state.foundation as Record<string, unknown>;
  const integrations = state.integrations as Record<string, unknown>;
  return foundation.aboutYou !== null && typeof foundation.aboutYou === 'object' &&
    !Array.isArray(foundation.aboutYou) &&
    integrations.calendar !== null && typeof integrations.calendar === 'object' &&
    !Array.isArray(integrations.calendar) &&
    integrations.gmail !== null && typeof integrations.gmail === 'object' &&
    !Array.isArray(integrations.gmail);
}

export function saveState(state: AppState): boolean {
  if (typeof window === 'undefined') return false;
  if (!isPersistableAlchemyState(state)) {
    console.error('Refusing to overwrite Alchemy storage with an incomplete state payload.');
    return false;
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch (err) {
    console.error('Failed to save state to localStorage:', err);
    return false;
  }
}

export function resetState(): AppState {
  if (typeof window !== 'undefined') {
    // Clear both current and legacy keys. Otherwise loadState() can fall back
    // to the legacy payload after a reset and silently resurrect old data.
    // Storage can be unavailable in restricted/private browser contexts; the
    // in-memory reset should still complete and the normal save path will
    // surface whether the new state could be persisted.
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch {
      // Do not let a browser storage exception prevent the in-memory reset.
    }
  }
  return { ...INITIAL_STATE };
}
