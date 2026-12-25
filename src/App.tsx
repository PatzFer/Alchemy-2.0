import { addCustomRecipe, recipeFromJarvis } from './lib/jarvisRecipe';
import { WeekPlanCard } from './components/WeekPlanCard';
import { TodayView } from './components/views/TodayView';
import { WeekView } from './components/views/WeekView';
import { shiftMissedTasks } from './lib/autoShift';
import { drawTarot } from './lib/tarot';
import { planWeek, applyPlan } from './lib/weekPlanner';
import { checkRecipeAgainstTaste, tasteRulesFromProfile } from './lib/foodTaste';
import { estimateRecipePerPortion } from './lib/nutritionEstimate';
import React, { useState, useEffect, useRef } from 'react';
import {
  Navigation,
  NavTab,
} from './components/Navigation';
import { watNuPromptWithEnergy } from './lib/jarvisPrompts';
import { energyLabel, nextLocalDate } from './lib/energyCheckIn';
import { AIAssistantDrawer } from './components/AIAssistantDrawer';
import { OfflineIndicator } from './components/OfflineIndicator';
import { NotificationCenterModal } from './components/NotificationCenterModal';
import { TasksView } from './components/views/TasksView';
import { CalendarView } from './components/views/CalendarView';
import { MarilunaHubView } from './components/views/MarilunaHubView';
import { PriveDomainView } from './components/views/PriveDomainView';
import { SettingsView } from './components/views/SettingsView';
import { PasswordLogin } from './components/PasswordLogin';
import { FirstTimeSetup } from './components/onboarding/FirstTimeSetup';
import { getNextRecurringTaskDate } from './lib/taskRecurrence';
import {
  loadState,
  saveState,
  resetState,
  AppState,
  DEFAULT_INTEGRATIONS_STATE,
} from './lib/storage';
import { getCachedAccessToken, createRealCalendarEventInApi, deleteRealCalendarEventInApi, googleSignInForService } from './lib/googleAuthService';
import { validateCalendarEventInput } from './lib/calendarValidation';

const CALENDAR_EVENTS_SCOPE = 'https://www.googleapis.com/auth/calendar.events';
import {
  ActiveWorldFilter,
  Task,
  Goal,
  Idea,
  Project,
  CalendarEvent,
  LifeProfile,
  MemoryItem,
  ContentPost,
  AssistantMessage,
  CycleProfile,
  DailyCheckIn,
  DailyIntention,
  Realm,
  NotificationSettings,
  FoundationData,
} from './types';
import { evaluateSmartNotifications } from './lib/notificationEngine';
import { applyFoundationToAppState, routineSlotFromTitle } from './lib/foundationDefaults';
import { dueLifeReminders, reminderTaskDate, snoozeUntil } from './lib/lifeReminders';
import { upsertStepsSession } from './lib/healthConnectSync';
import { Sparkles } from 'lucide-react';
import { CheckInModal } from './components/CheckInModal';
import { purgeExpiredDailyCheckIns } from './lib/healthUtils';
import { createAlchemyBackup, downloadAlchemyBackupFile, verifyAlchemyBackup, isBackupFileSizeAllowed } from './lib/backup';
import { isValidCalendarDate, getLocalCalendarDateString } from './lib/calendarDate';
import { getMarilunaCycleHint } from './lib/cycleUtils';
import { addWaterBottles, bodyToday, lowerWaterTargetToTwo } from './lib/todayDashboard';
import { garmentJob, gotoPrivate } from './lib/garmentCheckJob';
import { GarmentCheckToast } from './components/styling/GarmentCheckToast';
import { currentWeekChoices, reviewInviteDue, reviewWeekFor, type WeekRange, type WeekReview } from './lib/weekReview';
import { WeekReviewSheet } from './components/review/WeekReviewSheet';
import { DailyRitualCard } from './components/ritual/DailyRitualCard';
import { ritualStreak, upsertRitual, type DailyRitual } from './lib/dailyRitual';
import { ENERGY_VALUE, checkInOn } from './lib/checkIn';
import { addMeasurement } from './lib/measurementEntry';
import { readingToProgressLog } from './lib/scaleReading';
import { mergeRenphoProgressLogs } from './lib/renphoCsv';
import { useHealthConnectInbox } from './lib/useHealthConnectInbox';
import { useCloudSync } from './lib/useCloudSync';
import { CloudConflictDialog } from './components/CloudConflictDialog';
import { resolveWorkSchedule, workContextLine } from './lib/dayGuard';

const getLocalDateString = (date = new Date()): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export default function App() {
  const [state, setState] = useState<AppState>(() => loadState());
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(() => {
    try { return localStorage.getItem('alchemy_last_saved_at'); } catch { return null; }
  });
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(() => {
    try { return localStorage.getItem('alchemy_last_backup_at'); } catch { return null; }
  });
  const [storageSaveError, setStorageSaveError] = useState<string | null>(null);
  // Home-screen shortcuts (long-press the app icon) open the app at a specific place.
  const [launchTarget] = useState<string | null>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('share') === 'failed') sessionStorage.setItem('alchemy-share-failed', '1');
      return params.get('open');
    } catch { return null; }
  });
  const [currentTab, setCurrentTab] = useState<NavTab>(() =>
    launchTarget === 'instellingen' ? 'settings'
      : launchTarget === 'vandaag' ? 'today'
      : launchTarget === 'braindump' ? 'mariluna'
      : launchTarget === 'weegschaal' ? 'prive'
      : 'today');
  const [activeWorld, setActiveWorld] = useState<ActiveWorldFilter>(() => launchTarget === 'braindump' ? 'mariluna' : 'all');
  useEffect(() => {
    if (launchTarget) {
      try { window.history.replaceState(null, '', window.location.pathname); } catch { /* cosmetic */ }
    }
  }, [launchTarget]);
  const [isAssistantOpen, setIsAssistantOpen] = useState(false);

  // Back gesture / back button: go to the previous screen inside Alchemy instead of
  // jumping out to Home. Every screen change becomes a browser history entry.
  const restoringFromHistory = useRef(false);
  const shownScreen = useRef<{ tab: NavTab; world: ActiveWorldFilter; jarvis: boolean } | null>(null);
  useEffect(() => {
    const onPop = (event: PopStateEvent) => {
      const snap = event.state?.alchemy;
      if (!snap) return;
      const shown = shownScreen.current;
      // Already showing this screen (e.g. after closing Jarvis): nothing to restore.
      if (shown && shown.tab === snap.tab && shown.world === snap.world && shown.jarvis === Boolean(snap.jarvis)) return;
      restoringFromHistory.current = true;
      setCurrentTab(snap.tab);
      setActiveWorld(snap.world);
      setIsAssistantOpen(Boolean(snap.jarvis));
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  useEffect(() => {
    const snap = { tab: currentTab, world: activeWorld, jarvis: isAssistantOpen };
    shownScreen.current = snap;
    const current = window.history.state?.alchemy;
    if (restoringFromHistory.current) {
      restoringFromHistory.current = false;
      return;
    }
    if (!current) {
      window.history.replaceState({ ...(window.history.state || {}), alchemy: snap }, '');
      return;
    }
    if (current.tab === snap.tab && current.world === snap.world && Boolean(current.jarvis) === snap.jarvis) return;
    // Closing Jarvis with the X: step back instead of stacking another entry.
    if (current.jarvis && !snap.jarvis && current.tab === snap.tab && current.world === snap.world) {
      window.history.back();
      return;
    }
    window.history.pushState({ alchemy: snap }, '');
  }, [currentTab, activeWorld, isAssistantOpen]);
  const [isNotificationCenterOpen, setIsNotificationCenterOpen] = useState(false);

  // FINAL SECURITY ARCHITECTURE: Perimeter Lock & Session Management
  const [isAppAuthenticated, setIsAppAuthenticated] = useState<boolean>(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [passwordLoginEnabled, setPasswordLoginEnabled] = useState(false);
  const [passkeyAvailable, setPasskeyAvailable] = useState(false);
  const [isPreviewMode, setIsPreviewMode] = useState(false);
  const [, setInactivityLocked] = useState<boolean>(false);
  const [securityLevel, setSecurityLevel] = useState<1 | 2 | 3>(2);
  const [isSensitiveUnlocked, setIsSensitiveUnlocked] = useState<boolean>(true);
  const [, setInactivityTimeoutMins] = useState<number>(7 * 24 * 60);
  const [isSetupWizardOpen, setIsSetupWizardOpen] = useState<boolean>(() => state.setupStatus === 'not_started');

  const checkAuthStatus = async () => {
    try {
      const res = await fetch('/api/auth/status', { credentials: 'same-origin', cache: 'no-store' });
      if (!res.ok) throw new Error('Authentication status unavailable.');
      const data = await res.json();
      setIsAppAuthenticated(!!data.isAppAuthenticated);
      setIsPreviewMode(!!data.isPreviewMode);
      setPasswordLoginEnabled(!!data.passwordLoginEnabled);
      setPasskeyAvailable(!!data.hasPasskeys);
      if (data.currentSecurityLevel) setSecurityLevel(data.currentSecurityLevel);
      if (data.isSensitiveUnlocked !== undefined) setIsSensitiveUnlocked(data.isSensitiveUnlocked);
      if (data.inactivityTimeoutMinutes) setInactivityTimeoutMins(data.inactivityTimeoutMinutes);
    } catch {
      setIsAppAuthenticated(false);
      setPasswordLoginEnabled(false);
    } finally {
      setAuthChecked(true);
    }
  };

  useEffect(() => {
    void checkAuthStatus();
  }, []);

  // Encrypted cloud copy: keeps phone, tablet and computer in step once signed in.
  const cloudSync = useCloudSync(isAppAuthenticated && !isPreviewMode, state, setState);
  // Weegschaal, stappen en trainingen van het Alchemy Gezondheid-appje: pas ophalen
  // als de cloudkopie binnen is, anders zou die het nieuwe overschrijven.
  useHealthConnectInbox(
    setState,
    isAppAuthenticated && !isPreviewMode && ['synced', 'saving', 'unavailable', 'error', 'offline'].includes(cloudSync.status),
  );
  // A device that just received its data from the cloud must not reopen the first-run wizard.
  useEffect(() => {
    if (state.setupStatus === 'completed' || state.setupStatus === 'skipped') setIsSetupWizardOpen(false);
  }, [state.setupStatus]);

  // Keep the server-side inactivity clock accurate while the authenticated app is active.
  // The server persists this heartbeat for Supabase-backed sessions so a Render restart
  // does not incorrectly expire a session that was actively used.
  useEffect(() => {
    if (!isAppAuthenticated) return;
    let disposed = false;
    const heartbeat = async () => {
      try {
        const response = await fetch('/api/auth/activity', {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store',
        });
        if (disposed) return;
        if (response.status === 401) {
          setIsAppAuthenticated(false);
          setInactivityLocked(true);
          return;
        }
        if (!response.ok) return;
        const data = await response.json();
        if (!data.isAppAuthenticated) {
          setIsAppAuthenticated(false);
          setInactivityLocked(true);
        }
      } catch {
        // A transient network failure does not locally unlock or mutate anything.
      }
    };
    void heartbeat();
    const intervalId = window.setInterval(() => { void heartbeat(); }, 60_000);
    return () => {
      disposed = true;
      window.clearInterval(intervalId);
    };
  }, [isAppAuthenticated]);

  // Keep the explicit manual lock action available from Settings if desired.

  const handleLockApp = async () => {
    try {
      await fetch('/api/auth/lock-app', { method: 'POST' });
    } catch (err) {
      console.warn('Lock app endpoint error:', err);
    }
    setIsAppAuthenticated(false);
    setInactivityLocked(false);
  };

  const [isMorningModalOpen, setIsMorningModalOpen] = useState(false);
  /** Voor welke dag de check-in open staat (leeg = vandaag). */
  const [checkInDate, setCheckInDate] = useState<string | undefined>(undefined);

  // Geen ochtend-pop-up meer: de check-in is één tik bovenaan Vandaag; 'Meer vertellen' opent het formulier.

  const handleDismissMorningModal = () => {
    const todayStr = getLocalDateString();
    localStorage.setItem('lastMorningCheckInShownDate', todayStr);
    setIsMorningModalOpen(false);
  };

  // Quick Task Modal from Today view
  const [isQuickTaskModalOpen, setIsQuickTaskModalOpen] = useState(false);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickRealm, setQuickRealm] = useState<'personal' | 'mariluna'>('personal');
  const [quickKind, setQuickKind] = useState<'task' | 'reminder' | 'idea' | 'note' | 'appointment'>('task');
  const [quickDetails, setQuickDetails] = useState('');
  const [quickDate, setQuickDate] = useState(getLocalDateString());
  const [quickStartTime, setQuickStartTime] = useState('09:00');

  // Automatically persist changes to local storage
  useEffect(() => {
    // Never report a successful save when the browser rejected the write (e.g. quota exceeded).
    if (!saveState(state)) {
      setStorageSaveError('Je laatste wijzigingen konden niet op dit toestel worden opgeslagen. Maak eerst een back-up en controleer de beschikbare browseropslag.');
      return;
    }
    setStorageSaveError(null);
    const savedAt = new Date().toISOString();
    setLastSavedAt(savedAt);
    try { localStorage.setItem('alchemy_last_saved_at', savedAt); } catch { /* Timestamp is informational; state save already succeeded. */ }
  }, [state]);

  // Prevent duplicate external pushes when React replays effects in development Strict Mode.

  // Evaluate the notification digest whenever its source data changes.
  useEffect(() => {
    const settings = state.notificationSettings;
    if (!settings?.enabled) return;

    const generated = evaluateSmartNotifications({
      settings,
      existingNotifications: state.notifications || [],
      tasks: state.tasks || [],
      calendarEvents: state.calendarEvents || [],
      ideas: state.ideas || [],
      goals: state.goals || [],
      cycleProfile: state.cycleProfile,
      todayCheckIn: checkInOn(state.dailyCheckIns || [], getLocalDateString()),
    });
    if (!generated.length) return;

    const existingIds = new Set((state.notifications || []).map((item) => item.id));
    const newOnes = generated.filter((item) => !existingIds.has(item.id));
    if (!newOnes.length) return;

    // Phone notifications come from the server (web push), so they also arrive when
    // the app is closed; in here they only appear in the in-app list (no doubles).
    setState((previous) => {
      const previousIds = new Set((previous.notifications || []).map((item) => item.id));
      const additions = newOnes.filter((item) => !previousIds.has(item.id));
      if (!additions.length) return previous;
      return {
        ...previous,
        notifications: [...additions, ...(previous.notifications || [])].slice(0, 30),
      };
    });
  }, [
    state.tasks,
    state.calendarEvents,
    state.ideas,
    state.goals,
    state.dailyCheckIns,
    state.cycleProfile,
    state.notificationSettings,
    state.notifications,
    state.integrations?.pushNotifications?.enabled,
  ]);

  const unreadNotificationCount = (state.notifications || []).filter(
    (n) => !n.read && !n.isRead
  ).length;

  // Tasks handlers
  const handleToggleTask = (taskId: string) => {
    setState((prev) => {
      const current = prev.tasks.find((task) => task.id === taskId);
      if (!current) return prev;

      const completing = current.status !== 'completed';
      const updatedTasks = prev.tasks.map((task) =>
        task.id === taskId
          ? {
              ...task,
              status: completing ? 'completed' as const : 'todo' as const,
              missed: false,
              completedAt: completing ? new Date().toISOString() : undefined,
            }
          : task
      );

      // A recurring task creates its next occurrence only when completed.
      // Keep the original occurrence in history and reset subtasks on the new one.
      if (completing && current.recurring !== 'none' && current.dueDate) {
        const nextDueDate = getNextRecurringTaskDate(current.dueDate, current.recurring, getLocalDateString());
        // Invalid legacy dates must never create malformed "NaN-NaN-NaN" tasks.
        if (nextDueDate) {
          const nextOccurrence: Task = {
            ...current,
            id: `${current.id}-${nextDueDate}-${Date.now()}`,
            dueDate: nextDueDate,
            status: 'todo',
            missed: false,
            completedAt: undefined,
            subtasks: (current.subtasks || []).map((subtask) => ({
              ...subtask,
              id: `${subtask.id}-${nextDueDate}`,
              completed: false,
            })),
            createdAt: nextDueDate,
          };
          updatedTasks.unshift(nextOccurrence);
        }
      }

      return { ...prev, tasks: updatedTasks };
    });
  };

  const handleSaveTask = (taskPayload: Partial<Task>) => {
    setState((prev) => {
      const exists = prev.tasks.some((t) => t.id === taskPayload.id);
      if (exists) {
        return {
          ...prev,
          tasks: prev.tasks.map((t) =>
            t.id === taskPayload.id ? ({ ...t, ...taskPayload } as Task) : t
          ),
        };
      }
      return {
        ...prev,
        tasks: [taskPayload as Task, ...prev.tasks],
      };
    });
  };

  const handleDeleteTask = (taskId: string) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.id !== taskId),
    }));
  };

  const handleRescheduleTask = (taskId: string, newDate: string) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              dueDate: newDate,
              missed: false,
              rescheduleSuggestion: undefined,
            }
          : t
      ),
    }));
  };


  // Calendar handlers
  const handleSyncCalendarEvents = (googleEvents: CalendarEvent[]) => {
    setState((prev) => {
      const localEventsOnly = (prev.calendarEvents || []).filter(
        (e) => !e.isExternalSync && e.source !== 'google'
      );
      return {
        ...prev,
        calendarEvents: [...localEventsOnly, ...googleEvents],
      };
    });
  };

  /**
   * Adds an event in Alchemy and, when Google Calendar is connected with write access,
   * also in Google (labelled ✦, green for Privé, purple for Mariluna).
   */
  const handleAddCalendarEvent = async (
    evt: Partial<CalendarEvent>,
    addedBy: 'jarvis' | 'alchemy' = 'alchemy',
  ): Promise<'google' | 'local' | 'google_failed'> => {
    const newEvent: CalendarEvent = {
      id: evt.id || `evt-${Date.now()}`,
      title: evt.title || 'Nieuwe Afspraak',
      date: evt.date || getLocalDateString(),
      startTime: evt.startTime || '09:00',
      endTime: evt.endTime || '10:00',
      realm: evt.realm || 'personal',
      type: evt.type || 'appointment',
      location: evt.location,
      notes: evt.notes,
      isExternalSync: false,
      source: 'alchemy',
    };

    const isConnected = state.integrations?.calendar?.status === 'connected';
    const canWrite = isConnected && !state.integrations?.calendar?.readOnly;
    let result: 'google' | 'local' | 'google_failed' = 'local';

    if (canWrite) {
      const push = async (token: string) => {
        const { googleEventId } = await createRealCalendarEventInApi(token, newEvent, addedBy);
        newEvent.googleEventId = googleEventId;
        newEvent.isExternalSync = true;
      };
      try {
        let token = getCachedAccessToken('calendar');
        if (!token) token = (await googleSignInForService([CALENDAR_EVENTS_SCOPE], 'calendar')).accessToken;
        try {
          await push(token);
        } catch (err: any) {
          if (err?.message !== 'AUTHENTICATION_EXPIRED') throw err;
          // Google tokens last about an hour: ask once more, then retry.
          await push((await googleSignInForService([CALENDAR_EVENTS_SCOPE], 'calendar')).accessToken);
        }
        result = 'google';
      } catch (err: any) {
        console.warn('Could not push event to Google Calendar API:', err?.message);
        result = 'google_failed';
      }
    }

    setState((prev) => ({
      ...prev,
      calendarEvents: [...prev.calendarEvents, newEvent],
    }));
    return result;
  };

  /**
   * Haalt een afspraak weg, in Alchemy en (als ze uit Google komt of erin staat) ook in Google.
   * Lukt Google niet, dan blijft ze ook in Alchemy staan: anders komt ze bij de volgende sync terug.
   */
  const handleDeleteCalendarEvent = async (eventId: string): Promise<'done' | 'readonly' | 'google_failed' | 'missing'> => {
    const evt = state.calendarEvents.find((e) => e.id === eventId);
    if (!evt) return 'missing';
    if (evt.googleEventId) {
      const cal = state.integrations?.calendar;
      if (cal?.status !== 'connected' || cal.readOnly) return 'readonly';
      try {
        let token = getCachedAccessToken('calendar');
        if (!token) token = (await googleSignInForService([CALENDAR_EVENTS_SCOPE], 'calendar')).accessToken;
        try {
          await deleteRealCalendarEventInApi(token, evt.googleEventId);
        } catch (err: any) {
          if (err?.message !== 'AUTHENTICATION_EXPIRED') throw err;
          await deleteRealCalendarEventInApi((await googleSignInForService([CALENDAR_EVENTS_SCOPE], 'calendar')).accessToken, evt.googleEventId);
        }
      } catch (err: any) {
        console.warn('Could not delete Google Calendar event:', err?.message);
        return 'google_failed';
      }
    }
    setState((prev) => ({ ...prev, calendarEvents: prev.calendarEvents.filter((e) => e.id !== eventId) }));
    return 'done';
  };

  // Goals handlers
  const handleSaveGoal = (goalPayload: Partial<Goal>) => {
    setState((prev) => {
      const existing = prev.goals.find((g) => g.id === goalPayload.id);
      if (existing) {
        return {
          ...prev,
          goals: prev.goals.map((g) =>
            g.id === goalPayload.id ? ({ ...g, ...goalPayload } as Goal) : g
          ),
        };
      }
      const newGoal: Goal = {
        id: goalPayload.id || 'g-' + Date.now(),
        title: goalPayload.title || 'Nieuw doel',
        description: goalPayload.description || '',
        realm: goalPayload.realm || 'mariluna',
        timeframe: goalPayload.timeframe || 'quarter',
        status: goalPayload.status || 'active',
        priority: goalPayload.priority || 'normal',
        progress: goalPayload.progress || 0,
        targetDate: goalPayload.targetDate,
        startDate: goalPayload.startDate,
        endDate: goalPayload.endDate,
        notes: goalPayload.notes,
        connectedProjectIds: goalPayload.connectedProjectIds || [],
        connectedTaskIds: goalPayload.connectedTaskIds || [],
        connectedContentIds: goalPayload.connectedContentIds || [],
        milestones: goalPayload.milestones || [],
        measurableTarget: goalPayload.measurableTarget,
        autoTrack: goalPayload.autoTrack,
        createdAt: new Date().toISOString(),
      };
      return {
        ...prev,
        goals: [newGoal, ...prev.goals],
      };
    });
  };

  const handleDeleteGoal = (goalId: string) => {
    setState((prev) => ({
      ...prev,
      goals: prev.goals.filter((g) => g.id !== goalId),
    }));
  };

  const handleToggleMilestone = (goalId: string, milestoneId: string) => {
    setState((prev) => ({
      ...prev,
      goals: prev.goals.map((g) => {
        if (g.id !== goalId) return g;
        const updatedMilestones = (g.milestones || []).map((m) =>
          m.id === milestoneId ? { ...m, completed: !m.completed } : m
        );
        const completedCount = updatedMilestones.filter((m) => m.completed).length;
        const progress = updatedMilestones.length > 0 ? Math.round((completedCount / updatedMilestones.length) * 100) : g.progress;
        return {
          ...g,
          milestones: updatedMilestones,
          progress,
        };
      }),
    }));
  };

  // Intentions handlers
  const handleSaveIntention = (title: string, realm: Realm = 'personal', dateStr?: string) => {
    const targetDate = dateStr || getLocalDateString();
    const cleanTitle = title.trim();
    if (!cleanTitle) return;

    setState((prev) => {
      const existingList = prev.intentions || [];
      const existingIndex = existingList.findIndex(
        (i) => i.date === targetDate && i.realm === realm
      );

      if (existingIndex >= 0) {
        const updatedList = [...existingList];
        updatedList[existingIndex] = {
          ...updatedList[existingIndex],
          title: cleanTitle,
          status: 'active',
          completed: false,
        };
        return { ...prev, intentions: updatedList };
      } else {
        const newIntention: DailyIntention = {
          id: `int-${targetDate}-${Date.now()}`,
          title: cleanTitle,
          date: targetDate,
          realm: realm,
          status: 'active',
          completed: false,
          createdAt: new Date().toISOString(),
        };
        return { ...prev, intentions: [newIntention, ...existingList] };
      }
    });
  };

  const handleCompleteIntention = (intentionId: string) => {
    const todayStr = getLocalDateString();
    setState((prev) => ({
      ...prev,
      intentions: (prev.intentions || []).map((i) =>
        i.id === intentionId
          ? {
              ...i,
              completed: true,
              status: 'completed',
              completedAt: new Date().toISOString(),
              lastPromptedDate: todayStr,
            }
          : i
      ),
    }));
  };



  // Ideas handlers
  const handleSaveIdea = (ideaPayload: Partial<Idea>) => {
    setState((prev) => {
      const targetId = ideaPayload.id;
      if (targetId && prev.ideas.some((i) => i.id === targetId)) {
        return {
          ...prev,
          ideas: prev.ideas.map((i) =>
            i.id === targetId
              ? {
                  ...i,
                  ...ideaPayload,
                  lastRevisitedAt: ideaPayload.lastRevisitedAt || getLocalDateString(),
                }
              : i
          ),
        };
      }

      const newIdea: Idea = {
        id: targetId || 'i-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7),
        title: ideaPayload.title || 'Untitled Idea',
        content: ideaPayload.content || '',
        realm: ideaPayload.realm || (activeWorld === 'mariluna' ? 'mariluna' : 'personal'),
        category: ideaPayload.category,
        status: ideaPayload.status || 'raw',
        createdAt: ideaPayload.createdAt || getLocalDateString(),
        lastRevisitedAt: ideaPayload.lastRevisitedAt || getLocalDateString(),
        ...ideaPayload,
      };

      return {
        ...prev,
        ideas: [newIdea, ...prev.ideas],
      };
    });
  };

  const handleConvertToProject = (ideaId: string) => {
    const idea = state.ideas.find((i) => i.id === ideaId);
    if (!idea || idea.realm !== 'mariluna') return;

    const newProject: Project = {
      id: 'p-' + Date.now(),
      title: idea.title,
      description: idea.content,
      realm: idea.realm,
      status: 'planning',
      progress: 0,
      taskIds: [],
      ideaIds: [idea.id],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    setState((prev) => ({
      ...prev,
      projects: [...prev.projects, newProject],
      ideas: prev.ideas.map((i) =>
        i.id === ideaId ? { ...i, status: 'converted_to_project' as const, convertedToType: 'project' as const } : i
      ),
    }));

    setActiveWorld(idea.realm);
    setCurrentTab(idea.realm === 'mariluna' ? 'mariluna' : 'prive');
  };

  const handleSaveProject = (projectData: Partial<Project>) => {
    setState((prev) => {
      const existing = prev.projects.find((p) => p.id === projectData.id);
      if (existing) {
        return {
          ...prev,
          projects: prev.projects.map((p) =>
            p.id === projectData.id ? ({ ...p, ...projectData, updatedAt: new Date().toISOString() } as Project) : p
          ),
        };
      }
      const newProj: Project = {
        id: projectData.id || 'p-' + Date.now(),
        title: projectData.title || 'Untitled Project',
        description: projectData.description || '',
        realm: projectData.realm || 'mariluna',
        goalId: projectData.goalId,
        status: projectData.status || 'planning',
        progress: projectData.progress || 0,
        taskIds: projectData.taskIds || [],
        ideaIds: projectData.ideaIds || [],
        relatedContentIds: projectData.relatedContentIds || [],
        priority: projectData.priority || 'normal',
        startDate: projectData.startDate,
        deadline: projectData.deadline,
        notes: projectData.notes,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      return {
        ...prev,
        projects: [...prev.projects, newProj],
      };
    });
  };

  const handleDeleteProject = (projectId: string) => {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.filter((p) => p.id !== projectId),
    }));
  };

  const handleDeleteIdea = (ideaId: string) => {
    setState((prev) => ({
      ...prev,
      ideas: prev.ideas.filter((i) => i.id !== ideaId),
      projects: prev.projects.map((p) => (p.ideaIds?.includes(ideaId) ? { ...p, ideaIds: p.ideaIds.filter((id) => id !== ideaId) } : p)),
    }));
  };

  const handleArchiveIdea = (ideaId: string) => {
    setState((prev) => ({
      ...prev,
      ideas: prev.ideas.map((i) =>
        i.id === ideaId ? { ...i, status: 'archived' as const } : i
      ),
    }));
  };


  // Content Plan handlers
  const handleAddContentPost = (post: Partial<ContentPost>) => {
    setState((prev) => ({
      ...prev,
      contentPlan: {
        ...prev.contentPlan,
        posts: [...prev.contentPlan.posts, post as ContentPost],
      },
    }));
  };

  // Profile & Routines handlers
  const handleUpdateProfile = (profile: LifeProfile) => {
    setState((prev) => ({ ...prev, lifeProfile: profile }));
  };

  // Cycle & Check-in handlers
  const handleUpdateCycleProfile = (cycleProfile: CycleProfile) => {
    setState((prev) => ({ ...prev, cycleProfile }));
  };

  const handleSaveDailyCheckIn = (checkIn: DailyCheckIn) => {
    setState((prev) => {
      // Eén check-in per dag: wat er al stond voor die dag + het nieuwe, samengevoegd.
      const sameDay = prev.dailyCheckIns.filter((c) => c.date === checkIn.date || c.id === checkIn.id);
      const merged = checkInOn([...sameDay, { ...checkIn, timestamp: checkIn.timestamp || new Date().toISOString() }], checkIn.date)!;
      const updated: DailyCheckIn[] = [merged, ...prev.dailyCheckIns.filter((c) => !(c.date === checkIn.date || c.id === checkIn.id))];
      // Apply 2-month retention purge
      const purged = purgeExpiredDailyCheckIns(updated, 2);
      return { ...prev, dailyCheckIns: purged };
    });
    handleDismissMorningModal();
  };

  // Notification handlers
  const handleUpdateNotificationSettings = (notificationSettings: NotificationSettings) => {
    setState((prev) => ({ ...prev, notificationSettings }));
  };

  const handleDismissNotification = (id: string) => {
    setState((prev) => ({
      ...prev,
      notifications: (prev.notifications || []).map((n) =>
        n.id === id ? { ...n, read: true, isRead: true } : n
      ),
    }));
  };

  const handleMarkAllNotificationsRead = () => {
    setState((prev) => ({
      ...prev,
      notifications: (prev.notifications || []).map((n) => ({ ...n, read: true, isRead: true })),
    }));
  };

  const handleClearAllNotifications = () => {
    setState((prev) => ({
      ...prev,
      notifications: [],
    }));
  };


  // Memory handlers
  const handleAddMemory = (memory: Partial<MemoryItem>) => {
    setState((prev) => ({
      ...prev,
      memories: [memory as MemoryItem, ...prev.memories],
    }));
  };

  const handleDeleteMemory = (id: string) => {
    setState((prev) => ({
      ...prev,
      memories: prev.memories.filter((m) => m.id !== id),
    }));
  };

  const handleUpdateMemories = (updater: (prev: MemoryItem[]) => MemoryItem[]) => {
    setState((prev) => ({
      ...prev,
      memories: updater(prev.memories || []),
    }));
  };

  // Assistant messaging & structured actions
  const handleAddAssistantMessage = (msg: AssistantMessage) => {
    setState((prev) => ({
      ...prev,
      chatHistory: [...prev.chatHistory, msg],
    }));
  };

  const addedCalendarKeys = useRef(new Set<string>());
  const handleExecuteAssistantAction = (action: any) => {
    if (!action) return;
    const payload = action.payload || {};
    // The action card carries the workspace selected in Jarvis. Never let a
    // model-suggested payload silently file a task or memory in the other realm.
    const workspace: Realm = action.workspace === 'mariluna' || action.workspace === 'personal'
      ? action.workspace
      : activeWorld === 'mariluna' ? 'mariluna' : 'personal';

    if (action.type === 'SUGGEST_TASK' || action.type === 'ADD_TASK') {
      handleSaveTask({
        id: 't-' + Date.now(),
        title: payload.title || 'Aanbevolen actie',
        description: payload.description || '',
        realm: workspace,
        category: payload.category || (workspace === 'mariluna' ? 'strategy' : 'self-care'),
        priority: payload.priority === 'low' || payload.priority === 'medium' ? payload.priority : 'high',
        dueDate: payload.dueDate || getLocalDateString(),
        estimatedDuration: payload.duration || 30,
        recurring: 'none',
        status: 'todo',
        subtasks: [],
        createdAt: getLocalDateString(),
      });
      // When the task came from an existing idea in the same world, that idea is done.
      const sourceIdea = typeof payload.ideaId === 'string'
        ? state.ideas.find((idea) => idea.id === payload.ideaId && idea.realm === workspace)
        : undefined;
      if (sourceIdea) handleSaveIdea({ id: sourceIdea.id, status: 'archived', convertedToType: 'task' });
      setActiveWorld(workspace);
      setIsAssistantOpen(false);
      setCurrentTab('tasks');
    } else if (action.type === 'MOVE_IDEA_TO_PRIVE' && workspace === 'mariluna') {
      // Only on her confirmation, only an existing Mariluna idea, and only towards Privé.
      const idea = typeof payload.ideaId === 'string'
        ? state.ideas.find((item) => item.id === payload.ideaId && item.realm === 'mariluna')
        : undefined;
      if (idea) {
        handleSaveIdea({ id: idea.id, realm: 'personal', connectedProjectId: undefined, contentPillar: undefined, relatedContentIds: [], weekFocus: undefined });
      }
    } else if (action.type === 'RESCHEDULE_TASK') {
      const taskId = typeof payload.taskId === 'string' ? payload.taskId : '';
      const newDate = typeof payload.newDate === 'string' ? payload.newDate : '';
      const taskExistsInWorkspace = state.tasks.some((task) => task.id === taskId && task.realm === workspace);
      if (taskExistsInWorkspace && isValidCalendarDate(newDate)) {
        handleRescheduleTask(taskId, newDate);
      }
    } else if (action.type === 'ADD_CALENDAR_EVENT') {
      // Only after she pressed the confirm button; validated like a hand-made event.
      // Meerdere dagen ("26, 27 en 28 december") = één afspraak per dag.
      const reply = (content: string) => handleAddAssistantMessage({
        id: `msg-${Date.now()}-cal`, role: 'assistant', content, timestamp: new Date().toISOString(), world: workspace,
      });
      const rawDates = Array.isArray(payload.dates) ? payload.dates : [payload.date];
      const dates: string[] = [...new Set<string>(rawDates.filter((d: unknown): d is string => typeof d === 'string'))].sort().slice(0, 14);
      const base = {
        title: typeof payload.title === 'string' ? payload.title.trim() : '',
        startTime: typeof payload.startTime === 'string' ? payload.startTime : '',
        endTime: typeof payload.endTime === 'string' ? payload.endTime : '',
      };
      const candidates = (dates.length ? dates : ['']).map((date) => ({ ...base, date }));
      const problem = candidates.map((c) => validateCalendarEventInput(c)).find(Boolean);
      if (problem) {
        reply(`Hm, dat kon ik niet in je agenda zetten: ${problem.toLowerCase()} Zeg het nog eens met datum en uur?`);
        return;
      }
      const fresh = candidates.filter((c) => {
        const onceKey = `${workspace}|${c.title}|${c.date}|${c.startTime}`;
        if (addedCalendarKeys.current.has(onceKey)) return false; // double tap
        addedCalendarKeys.current.add(onceKey);
        return true;
      });
      if (fresh.length === 0) return;
      void (async () => {
        const results: string[] = [];
        for (const c of fresh) {
          results.push(await handleAddCalendarEvent({
            ...c,
            realm: workspace,
            type: 'appointment',
            location: typeof payload.location === 'string' ? payload.location : undefined,
            notes: typeof payload.notes === 'string' ? payload.notes : undefined,
          }, 'jarvis'));
        }
        const nice = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('nl-BE', { weekday: 'short', day: 'numeric', month: 'short' });
        const when = fresh.length === 1 ? `${fresh[0].date} om ${fresh[0].startTime}` : `${fresh.map((c) => nice(c.date)).join(', ')}, telkens om ${base.startTime}`;
        const where = results.includes('google_failed') ? 'google_failed' : results.every((r) => r === 'google') ? 'google' : 'local';
        reply(where === 'google'
          ? `Staat erin: "${base.title}", ${when}${fresh.length > 1 ? ` (${fresh.length} aparte afspraken)` : ''}. In je Google Agenda herken je ze aan het ✦.`
          : where === 'google_failed'
            ? `"${base.title}" staat in Alchemy, maar Google wou niet mee. Verbind je agenda even opnieuw bij Instellingen → Koppelingen.`
            : `"${base.title}" staat in je Alchemy-agenda (${when}). Wil je het ook in Google? Geef Alchemy dan toestemming om afspraken toe te voegen.`);
      })();
    } else if (action.type === 'ADD_GOAL_STEPS') {
      // Kleine stappen bij een bestaand doel, pas na haar tik.
      const reply = (content: string) => handleAddAssistantMessage({
        id: `msg-${Date.now()}-goal`, role: 'assistant', content, timestamp: new Date().toISOString(), world: workspace,
      });
      const goal = state.goals.find((g) => g.id === payload.goalId && g.realm === workspace);
      const titles: string[] = (Array.isArray(payload.steps) ? payload.steps : [])
        .filter((x: unknown): x is string => typeof x === 'string')
        .map((x: string) => x.trim().slice(0, 140)).filter(Boolean).slice(0, 10);
      if (!goal || titles.length === 0) {
        reply('Hm, ik weet niet goed bij welk doel dat hoort. Zeg eens de naam van het doel?');
      } else {
        const now = new Date();
        const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        const nm = new Date(now.getFullYear(), now.getMonth() + 1, 1);
        const month = payload.when === 'later' ? `${nm.getFullYear()}-${String(nm.getMonth() + 1).padStart(2, '0')}` : thisMonth;
        const existing = new Set((goal.milestones || []).map((m) => m.title.toLowerCase()));
        const fresh = titles.filter((t) => !existing.has(t.toLowerCase()));
        if (fresh.length === 0) {
          reply(`Die stappen staan al bij "${goal.title}".`);
        } else {
          setState((prev) => ({
            ...prev,
            goals: prev.goals.map((g) => {
              if (g.id !== goal.id) return g;
              const milestones = [...(g.milestones || []), ...fresh.map((title, i) => ({ id: `m-${Date.now()}-${i}`, title, completed: false, month }))];
              const done = milestones.filter((m) => m.completed).length;
              return { ...g, milestones, progress: Math.round((done / milestones.length) * 100) };
            }),
          }));
          reply(`Staat erbij: ${fresh.length} stap${fresh.length === 1 ? '' : 'pen'} bij "${goal.title}" (${payload.when === 'later' ? 'voor later' : 'deze maand'}). Vink ze af wanneer je ze doet.`);
        }
      }
    } else if (action.type === 'DELETE_CALENDAR_EVENT') {
      const reply = (content: string) => handleAddAssistantMessage({
        id: `msg-${Date.now()}-caldel`, role: 'assistant', content, timestamp: new Date().toISOString(), world: workspace,
      });
      const ids = (Array.isArray(payload.eventIds) ? payload.eventIds : [payload.eventId]).filter((x: unknown): x is string => typeof x === 'string').slice(0, 14);
      const targets = state.calendarEvents.filter((e) => ids.includes(e.id) && (e.realm || 'personal') === workspace);
      if (targets.length === 0) {
        reply('Hm, die afspraak vind ik niet (meer) in je agenda. Zeg eens welke dag en hoe ze heet?');
        return;
      }
      void (async () => {
        const outcomes = [];
        for (const t of targets) outcomes.push({ t, r: await handleDeleteCalendarEvent(t.id) });
        const done = outcomes.filter((o) => o.r === 'done');
        const nice = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('nl-BE', { weekday: 'short', day: 'numeric', month: 'short' });
        if (done.length === outcomes.length) reply(`Weg: ${done.map((o) => `"${o.t.title}" (${nice(o.t.date)})`).join(', ')}.${done.some((o) => o.t.googleEventId) ? ' Ook uit je Google Agenda.' : ''}`);
        else if (outcomes.some((o) => o.r === 'readonly')) reply('Die staat in je Google Agenda, en Alchemy mag daar nog alleen lezen. Open een nieuwe afspraak in de agenda en tik op "Geef Alchemy toestemming", dan kan ik hem weghalen.');
        else reply(`${done.length ? `${done.length} weg, maar ` : ''}Google wou even niet mee. Probeer het straks nog eens.`);
      })();
    } else if (action.type === 'SAVE_RECIPE' && workspace === 'personal') {
      const { recipe, problem } = recipeFromJarvis(payload);
      const reply = (content: string) => handleAddAssistantMessage({
        id: `msg-${Date.now()}-recipe`, role: 'assistant', content, timestamp: new Date().toISOString(), world: workspace,
      });
      if (!recipe) {
        reply(`Hm, dat recept kon ik niet bewaren: ${(problem || '').toLowerCase()} Vraag het me nog eens?`);
      } else {
        const result = addCustomRecipe(state.nutrition.customRecipes, recipe);
        if (!result.added) {
          reply(`"${recipe.name}" heb je al bij je recepten staan.`);
        } else {
          setState((prev) => ({
            ...prev,
            nutrition: { ...prev.nutrition, customRecipes: addCustomRecipe(prev.nutrition.customRecipes, recipe).list },
          }));
          const taste = checkRecipeAgainstTaste(recipe, tasteRulesFromProfile(state.foundation?.foodProfile));
          const macros = estimateRecipePerPortion(recipe);
          reply(
            `Bewaard ✦ "${recipe.name}" staat bij Maaltijden → Wat kan ik maken? (~${macros.kcal} kcal, ${macros.protein} g eiwit per portie). Hij kan nu ook in je weekmenu komen.` +
              (taste.blocked.length ? ` Let op: er zit ${taste.blocked.join(', ').toLowerCase()} in, dus ik zet hem niet in je weekmenu.` : '')
          );
        }
      }
    } else if (action.type === 'ADD_MEMORY') {
      handleAddMemory({
        content: payload.content || '',
        category: payload.category || 'Insight',
        realm: workspace,
      });
    } else if (action.type === 'CREATE_PROJECT' && workspace === 'mariluna') {
      const sourceIdeaId = typeof payload.ideaId === 'string' && state.ideas.some((idea) => idea.id === payload.ideaId)
        ? payload.ideaId
        : undefined;
      handleSaveProject({
        id: 'p-' + Date.now(),
        title: payload.title || 'Nieuw project',
        description: payload.description || '',
        realm: workspace,
        status: 'planning',
        progress: 0,
        taskIds: [],
        ideaIds: sourceIdeaId ? [sourceIdeaId] : [],
        priority: payload.priority === 'high' || payload.priority === 'low' ? payload.priority : 'normal',
      });
      if (sourceIdeaId) {
        handleSaveIdea({ id: sourceIdeaId, status: 'converted_to_project', convertedToType: 'project' });
      }
      setActiveWorld(workspace);
      setIsAssistantOpen(false);
      setCurrentTab(workspace === 'mariluna' ? 'mariluna' : 'prive');
    } else if (action.type === 'CREATE_CONTENT' && workspace === 'mariluna') {
      const sourceIdeaId = typeof payload.ideaId === 'string' && state.ideas.some((idea) => idea.id === payload.ideaId)
        ? payload.ideaId
        : undefined;
      handleAddContentPost({
        id: 'post-' + Date.now(),
        title: payload.title || 'Nieuw contentidee',
        description: payload.description || '',
        platform: payload.platform || 'Nog te bepalen',
        status: 'idea',
        pillar: payload.pillar || payload.theme || 'Nog te bepalen',
        relatedIdeaId: sourceIdeaId,
        notes: payload.notes || '',
        createdAt: new Date().toISOString(),
      });
      if (sourceIdeaId) {
        handleSaveIdea({ id: sourceIdeaId, status: 'converted', convertedToType: 'content' });
      }
      setActiveWorld('mariluna');
      setIsAssistantOpen(false);
      setCurrentTab('mariluna');
    }
  };

  // Backup handlers
  const handleExportData = async () => {
    try {
      const backup = await createAlchemyBackup(state);
      downloadAlchemyBackupFile(backup);
      const exportedAt = new Date().toISOString();
      setLastBackupAt(exportedAt);
      try { localStorage.setItem('alchemy_last_backup_at', exportedAt); } catch { /* Backup still downloaded; status can be re-established next time. */ }
    } catch (error) {
      console.error('Alchemy backup export failed:', error);
      alert('De back-up kon niet veilig worden aangemaakt. Probeer een recente browser.');
    }
  };

  const handleImportData = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const input = e.target;
    // Refuse oversized imports before FileReader allocates the full file and
    // JSON.parse duplicates it in memory. Normal Alchemy backups are far below
    // this ceiling; the limit protects mobile browsers from accidental huge files.
    if (!isBackupFileSizeAllowed(file.size)) {
      alert('Dit back-upbestand is groter dan 15 MB en kan niet veilig worden geïmporteerd. Controleer of je het juiste Alchemy-bestand hebt geselecteerd.');
      input.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        let restored: AppState;
        if (parsed?.format === 'p-m-alchemy-backup') {
          const verified = await verifyAlchemyBackup(parsed);
          restored = verified.payload;
        } else {
          // Backward compatibility for legacy raw-JSON exports. They have no checksum,
          // so require explicit confirmation and basic structural validation.
          const legacy = parsed as Partial<AppState>;
          const requiredArrays: (keyof AppState)[] = [
            'tasks', 'goals', 'ideas', 'projects', 'calendarEvents', 'memories',
            'dailyCheckIns', 'notifications', 'proactiveSuggestions',
          ];
          const valid = !!legacy && typeof legacy === 'object' &&
            requiredArrays.every((key) => Array.isArray(legacy[key])) &&
            !!legacy.foundation && typeof legacy.foundation === 'object' &&
            !!legacy.integrations && typeof legacy.integrations === 'object';
          if (!valid) throw new Error('Ongeldig of onvolledig back-upbestand.');
          const confirmed = window.confirm(
            'Dit is een oudere Alchemy-back-up zonder integriteitscontrole. Herstel kan de huidige gegevens vervangen. Maak eerst een actuele back-up. Wil je doorgaan?'
          );
          if (!confirmed) return;
          restored = legacy as AppState;
        }
        if (!window.confirm('Deze actie vervangt de huidige Alchemy-gegevens. Alchemy downloadt eerst automatisch een herstelkopie van je huidige gegevens. Wil je doorgaan?')) return;
        const rollbackBackup = await createAlchemyBackup(state);
        downloadAlchemyBackupFile(rollbackBackup);
        // Persist the verified restore before changing the in-memory UI state.
        // A quota/storage failure must never be presented as a successful restore.
        if (!saveState(restored)) {
          throw new Error('De back-up is geldig, maar kon niet op dit toestel worden opgeslagen. Je huidige gegevens zijn niet vervangen. Controleer de browseropslag en probeer opnieuw.');
        }
        setState(restored);
        alert('Alchemy-back-up gecontroleerd en hersteld. Er is eerst een herstelkopie van de vorige gegevens gedownload.');
      } catch (error) {
        console.error('Alchemy backup import failed:', error);
        alert(error instanceof Error ? error.message : 'De back-up kon niet worden gecontroleerd.');
      } finally {
        input.value = '';
      }
    };
    reader.onerror = () => {
      alert('Het back-upbestand kon niet worden gelezen.');
      input.value = '';
    };
    reader.readAsText(file, 'UTF-8');
  };

  const handleResetData = async () => {
    if (!window.confirm('Alle Alchemy-gegevens worden teruggezet naar de standaardinstellingen. Eerst wordt automatisch een herstelkopie gedownload. Wil je doorgaan?')) return;
    try {
      const rollbackBackup = await createAlchemyBackup(state);
      downloadAlchemyBackupFile(rollbackBackup);
      setState(resetState());
      alert('Alchemy is gereset. Je vorige gegevens zijn als herstelkopie gedownload.');
    } catch (error) {
      console.error('Alchemy reset backup failed:', error);
      alert('Reset geannuleerd: er kon geen veilige herstelkopie worden gemaakt.');
    }
  };

  const [activeContextItem, setActiveContextItem] = useState<any>(null);

  const todayCheckInForView = checkInOn(state.dailyCheckIns || [], getLocalDateString());
  // Kledingcheck op de achtergrond: het oordeel wordt hier bewaard, ook als Styling dicht is.
  useEffect(() => garmentJob.setSink((evaluation) => setState((prev) => ({
    ...prev,
    personalStyle: {
      ...prev.personalStyle,
      evaluations: [evaluation, ...(prev.personalStyle?.evaluations || []).filter((e) => e.id !== evaluation.id)].slice(0, 40),
    },
  }))), []);
  // Zondagse terugblik.
  const [reviewSheet, setReviewSheet] = useState<{ range: WeekRange; existing?: WeekReview } | null>(null);
  // Dagritueel (Privé): kaart + intentie 's ochtends, één zin 's avonds.
  const todayKey = getLocalDateString();
  // Eenmalig (ze vroeg erom): een test-herinnering voor 24 december, in Privé én Mariluna.
  const cloudReady = isAppAuthenticated && !isPreviewMode && ['synced', 'saving', 'unavailable', 'error', 'offline'].includes(cloudSync.status);
  useEffect(() => {
    // Pas na de cloudkopie, anders zou die het overschrijven.
    if (!cloudReady) return;
    try {
      if (localStorage.getItem('alchemy_test_reminder') || todayKey > '2026-12-24') return;
      localStorage.setItem('alchemy_test_reminder', '1');
    } catch { return; }
    setState((prev) => {
      const lr = prev.lifeReminders || {};
      if ((lr.custom || []).some((c) => c.id.startsWith('cr-test-'))) return prev;
      return { ...prev, lifeReminders: { ...lr, custom: [...(lr.custom || []),
        { id: 'cr-test-prive', realm: 'personal', title: 'test', date: '2026-12-24' },
        { id: 'cr-test-mariluna', realm: 'mariluna', title: 'test', date: '2026-12-24' }] } };
    });
  }, [cloudReady]); // eslint-disable-line react-hooks/exhaustive-deps
  // Eenmalig: de Renpho-meting van 20 september die Patz als screenshot doorstuurde.
  useEffect(() => {
    if (!cloudReady) return;
    try {
      if (localStorage.getItem('alchemy_add_measure_0920')) return;
      localStorage.setItem('alchemy_add_measure_0920', '1');
    } catch { return; }
    setState((prev) => {
      if ((prev.wellbeing?.bodyMeasurementHistory || []).some((h) => h.date === '2026-09-20')) return prev;
      return { ...prev, wellbeing: addMeasurement(prev.wellbeing, { date: '2026-09-20', unit: 'cm', notes: 'Renpho, nek 33,5 cm',
        measurements: { shoulder: 37.6, bicepLeft: 32.2, bicepRight: 31.0, chest: 104.2, waist: 90.9, abdomen: 105.1, hip: 120.5, thighLeft: 67.1, thighRight: 67.4, calfLeft: 42.5, calfRight: 43.4 } }, 20260920) };
    });
  }, [cloudReady]); // eslint-disable-line react-hooks/exhaustive-deps
  // Eenmalig: de Silvergear-weging van 20 september die Patz als screenshot doorstuurde.
  useEffect(() => {
    if (!cloudReady) return;
    try {
      if (localStorage.getItem('alchemy_add_weigh_0920')) return;
      localStorage.setItem('alchemy_add_weigh_0920', '1');
    } catch { return; }
    setState((prev) => {
      const logs = prev.wellbeing?.progressLogs || [];
      if (logs.some((l) => l.date === '2026-09-20' && l.weightKg)) return prev;
      const log = readingToProgressLog({ date: '2026-09-20', weightKg: 89.5, bodyFatPercentage: 45.4, muscleMassPercentage: 30.5, hydrationPercentage: 40.0, visceralFat: 18, bmrKcal: 1426 }, 'screenshot');
      return { ...prev, wellbeing: { ...prev.wellbeing, progressLogs: mergeRenphoProgressLogs(logs, [log]) } };
    });
  }, [cloudReady]); // eslint-disable-line react-hooks/exhaustive-deps
  const workSchedule = React.useMemo(() => resolveWorkSchedule(state.foundation?.lifeWork, state.lifeProfile), [state.foundation?.lifeWork, state.lifeProfile]);
  const dailyRituals = state.dailyRituals || [];
  const todayRitual = dailyRituals.find((r) => r.date === todayKey);
  const todayIntentionPersonal = (state.intentions || []).find((i) => i.date === todayKey && i.realm === 'personal');
  const todayEnergy = (() => { const e = checkInOn(state.dailyCheckIns || [], todayKey)?.energy; return e ? ENERGY_VALUE[e] : undefined; })();
  const updateRitual = (patch: Partial<DailyRitual>) => setState((prev) => ({ ...prev, dailyRituals: upsertRitual(prev.dailyRituals, getLocalDateString(), patch) }));
  const drawRitualCard = () => {
    const yesterday = dailyRituals.find((r) => r.date < todayKey)?.tarot;
    updateRitual({ tarot: drawTarot(Math.random, yesterday), drawnAt: new Date().toISOString() });
  };
  const saveRitualEvening = (line: string, kept?: DailyRitual['intentionKept']) => {
    updateRitual({ eveningLine: line || undefined, intentionKept: kept, eveningAt: new Date().toISOString() });
    if (kept === 'ja' && todayIntentionPersonal && !todayIntentionPersonal.completed) handleCompleteIntention(todayIntentionPersonal.id);
  };

  // Schuif op: naar de eerstvolgende goede plek vanaf morgen (zelfde regels als het weekplan).
  const moveTaskForward = (id: string) => setState((prev) => {
    const start = nextLocalDate(getLocalDateString());
    const r = planWeek({ tasks: prev.tasks, projects: prev.projects, events: prev.calendarEvents, schedule: workSchedule, startDate: start, days: 14, onlyTaskId: id });
    const item = r.items[0];
    return { ...prev, tasks: prev.tasks.map((t) => (t.id === id ? { ...t, dueDate: item?.date || start, plannedTime: item?.time } : t)) };
  });

  // Je stappen van vandaag tellen meteen als beweging (ook als ze al eerder binnenkwamen).
  const hcStepsToday = state.integrations?.healthConnect?.stepsDate === todayKey ? state.integrations?.healthConnect?.todaySteps : undefined;
  useEffect(() => {
    if (!isAppAuthenticated || hcStepsToday === undefined) return;
    setState((prev) => {
      const next = upsertStepsSession(prev.wellbeing.movementHistory || [], todayKey, hcStepsToday);
      return next === prev.wellbeing.movementHistory ? prev : { ...prev, wellbeing: { ...prev.wellbeing, movementHistory: next } };
    });
  }, [isAppAuthenticated, hcStepsToday, todayKey]);

  // Eenmalig: routines uit je basisprofiel stonden allemaal op 'ochtend'; zet ze op het juiste moment.
  useEffect(() => {
    if (!isAppAuthenticated || localStorage.getItem('alchemy_routine_slots') === 'done') return;
    const routines = state.lifeProfile?.routines || [];
    if (!routines.length) return;
    localStorage.setItem('alchemy_routine_slots', 'done');
    if (!routines.some((r) => r.id.startsWith('fr-lw-') && r.timeOfDay === 'morning' && routineSlotFromTitle(r.title) !== 'morning')) return;
    setState((prev) => ({ ...prev, lifeProfile: { ...prev.lifeProfile, routines: prev.lifeProfile.routines.map((r) => (r.id.startsWith('fr-lw-') && r.timeOfDay === 'morning' ? { ...r, timeOfDay: routineSlotFromTitle(r.title) } : r)) } }));
  }, [isAppAuthenticated, state.lifeProfile?.routines?.length]);

  // Eenmalig: waterdoel van 4 naar 2 flessen (1,5 L). Een zelf gekozen ander doel blijft.
  useEffect(() => {
    if (!isAppAuthenticated || localStorage.getItem('alchemy_water_two') === 'done') return;
    if ((state.wellbeing.waterTracker?.defaultTargetBottles ?? 4) !== 4) { localStorage.setItem('alchemy_water_two', 'done'); return; }
    setState((prev) => ({ ...prev, wellbeing: { ...prev.wellbeing, waterTracker: lowerWaterTargetToTwo(prev.wellbeing.waterTracker, getLocalDateString()) ?? prev.wellbeing.waterTracker } }));
  }, [isAppAuthenticated, state.wellbeing.waterTracker?.defaultTargetBottles]);

  // Elke ochtend: wat gisteren (of eerder) niet lukte, schuift vanzelf naar een goede dag. Geen lijst 'van eerder' meer.
  const [shiftedNote, setShiftedNote] = useState<string | null>(() => {
    const raw = localStorage.getItem('alchemy_autoshift');
    try { const v = raw ? JSON.parse(raw) : null; return v?.date === getLocalDateString() ? v.note : null; } catch { return null; }
  });
  useEffect(() => {
    if (!isAppAuthenticated) return;
    const today = getLocalDateString();
    const raw = localStorage.getItem('alchemy_autoshift');
    try { if (raw && JSON.parse(raw)?.date === today) return; } catch { /* opnieuw */ }
    setState((prev) => {
      const r = shiftMissedTasks({ tasks: prev.tasks, projects: prev.projects, events: prev.calendarEvents, schedule: workSchedule, today, nowHour: new Date().getHours() });
      const note = r.moved > 0 ? (r.moved === 1 ? 'Eén ding van eerder heb ik naar een betere dag geschoven.' : `${r.moved} dingen van eerder heb ik verdeeld over betere dagen.`) : null;
      localStorage.setItem('alchemy_autoshift', JSON.stringify({ date: today, note }));
      setShiftedNote(note);
      return r.moved > 0 ? { ...prev, tasks: r.tasks } : prev;
    });
  }, [isAppAuthenticated, todayKey]);

  const weekReviews = state.weekReviews || [];
  const reviewInvite = reviewInviteDue(getLocalDateString(), new Date().getHours(), weekReviews);
  const weekChoices = currentWeekChoices(getLocalDateString(), weekReviews);
  const openWeekReview = (range?: WeekRange, existing?: WeekReview) => {
    const r = range ?? reviewWeekFor(getLocalDateString());
    setReviewSheet({ range: r, existing: existing ?? weekReviews.find((w) => w.weekKey === r.weekKey) });
  };
  const saveWeekReview = (review: WeekReview) => setState((prev) => ({
    ...prev,
    weekReviews: [review, ...(prev.weekReviews || []).filter((w) => w.weekKey !== review.weekKey)].slice(0, 30),
  }));
  const toggleWeekChoice = (weekKey: string, index: number) => setState((prev) => ({
    ...prev,
    weekReviews: (prev.weekReviews || []).map((w) => w.weekKey !== weekKey ? w : { ...w, chosen: w.chosen.map((c, i) => i === index ? { ...c, done: !c.done } : c) }),
  }));
  const openStylingCheck = () => {
    gotoPrivate({ prive: 'style', styling: 'check' });
    setActiveWorld('personal');
    setCurrentTab('prive');
  };
  const hc = state.integrations?.healthConnect;
  const bodyForToday = bodyToday({
    today: todayKey,
    wellbeing: state.wellbeing,
    foodLog: state.nutrition?.foodLog,
    nutritionGoal: state.nutrition?.nutritionGoal,
    steps: hc?.status === 'connected' && hc.stepsDate === todayKey ? hc.todaySteps : undefined,
    heightCm: state.foundation?.patzIdentity?.heightMeters ? Math.round(state.foundation.patzIdentity.heightMeters * 100) : undefined,
    age: state.foundation?.patzIdentity?.age,
    fallbackWeightKg: state.foundation?.wellbeing?.currentWeightKg,
  });
  // Naar een plek in Privé springen (bv. Gezondheid → Beweging) vanuit Vandaag.
  const openPrivate = (tab: NavTab, wellbeingSub?: string) => {
    if (wellbeingSub) {
      const st = window.history.state || {};
      window.history.replaceState({ ...st, sub: { ...(st.sub || {}), wellbeing: wellbeingSub } }, '');
    }
    setActiveWorld('personal');
    setCurrentTab(tab);
  };

  const openAssistantWithPrompt = (prompt: string, contextItem?: any, world?: 'personal' | 'mariluna') => {
    // Jarvis only answers within one world. Use the explicit world, then the item's realm,
    // then the page the owner is on; without one, Jarvis asks her to choose first.
    const itemRealm = contextItem?.realm === 'personal' || contextItem?.realm === 'mariluna' ? contextItem.realm : undefined;
    const pageWorld = currentTab === 'mariluna' ? 'mariluna'
      : ['prive', 'cycle', 'wellbeing'].includes(currentTab) ? 'personal'
      : activeWorld === 'all' ? undefined : activeWorld;
    const targetWorld = world || itemRealm || pageWorld;
    if (targetWorld && activeWorld !== targetWorld) setActiveWorld(targetWorld);
    setActiveContextItem(contextItem || null);
    setIsAssistantOpen(true);
    const userMsg: AssistantMessage = {
      id: 'msg-' + Date.now(),
      role: 'user',
      content: prompt,
      timestamp: new Date().toISOString(),
      ...(targetWorld ? { world: targetWorld } : {}),
    };
    handleAddAssistantMessage(userMsg);
  };

  const handleUpdateFoundation = (updatedFoundation: FoundationData) => {
    setState((prev) => {
      const synced = applyFoundationToAppState(prev, updatedFoundation);
      const nextState: AppState = {
        ...synced,
        foundation: {
          ...updatedFoundation,
          isCompleted: true,
        },
        setupStatus: 'completed',
      };
      saveState(nextState);
      return nextState;
    });
  };

  const handleCompleteSetup = (completedFoundation: FoundationData) => {
    setState((prev) => {
      const synced = applyFoundationToAppState(prev, completedFoundation);
      const nextState: AppState = {
        ...synced,
        foundation: {
          ...completedFoundation,
          isCompleted: true,
        },
        setupStatus: 'completed',
      };
      saveState(nextState);
      return nextState;
    });
  };

  const handleSkipSetup = () => {
    setState((prev) => {
      const nextState: AppState = {
        ...prev,
        foundation: {
          ...prev.foundation,
          isSkipped: true,
        },
        setupStatus: 'skipped',
      };
      saveState(nextState);
      return nextState;
    });
  };

  // Optional First-Time Setup Wizard (launched when requested by user)
  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--app-bg)] text-[var(--text-primary)]">
        <div className="text-center space-y-3">
          <div className="font-serif tracking-[0.3em] text-lg">P&M ALCHEMY</div>
          <p className="text-sm opacity-70">Beveiligde sessie controleren…</p>
        </div>
      </div>
    );
  }

  if (!isAppAuthenticated) {
    return (
      <PasswordLogin
        passwordLoginEnabled={passwordLoginEnabled}
        passkeyAvailable={passkeyAvailable}
        onAuthenticated={() => { void checkAuthStatus(); }}
      />
    );
  }

  if (isSetupWizardOpen) {
    return (
      <div className="relative min-h-screen bg-[var(--app-bg)]">
        {cloudSync.conflict && (
          <CloudConflictDialog conflict={cloudSync.conflict} onChoose={(choice) => { void cloudSync.resolveConflict(choice); }} />
        )}
        <div className="fixed top-4 right-4 z-50">
          <button
            type="button"
            onClick={() => setIsSetupWizardOpen(false)}
            className="px-4 py-2 rounded-full bg-[var(--surface-1)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-2)] transition shadow-xs cursor-pointer flex items-center gap-1.5"
          >
            <span>✕</span>
            <span>{state.foundation?.aboutYou?.preferredLanguage === 'nl' ? 'Terug naar het begin' : 'Back to Dashboard'}</span>
          </button>
        </div>
        <FirstTimeSetup
          foundation={state.foundation}
          onSaveFoundation={(nextFoundation) => {
            setState((prev) => {
              const nextState = { ...prev, foundation: nextFoundation };
              saveState(nextState);
              return nextState;
            });
          }}
          onCompleteSetup={(completedFoundation) => {
            handleCompleteSetup(completedFoundation);
            setIsSetupWizardOpen(false);
          }}
          onSkipSetup={() => {
            handleSkipSetup();
            setIsSetupWizardOpen(false);
          }}
        />
      </div>
    );
  }

  const userLang = state.foundation?.aboutYou?.preferredLanguage || 'nl';

  return (
    <div className="min-h-screen bg-[var(--app-bg)] text-[var(--text-primary)] font-sans antialiased selection:bg-[#52634A] selection:text-[#F0EBDD]">
      {/* Offline Status Badge */}
      <OfflineIndicator />
      {isPreviewMode && (
        <div role="status" className="mx-auto mt-3 w-[calc(100%-2rem)] max-w-7xl rounded-xl border border-amber-500/30 bg-amber-50 px-4 py-2 text-center text-xs font-medium text-amber-900">
          Preview / Test Mode — gebruik uitsluitend testgegevens
        </div>
      )}

      {storageSaveError && (
        <div
          role="alert"
          aria-live="assertive"
          className="sticky top-0 z-[90] mx-3 mt-3 rounded-xl border border-[#B45309]/40 bg-[#FFF7ED] px-4 py-3 text-sm text-[#9A3412] shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="font-medium">{storageSaveError}</p>
            <button
              type="button"
              onClick={() => {
                if (saveState(state)) {
                  setStorageSaveError(null);
                  const savedAt = new Date().toISOString();
                  setLastSavedAt(savedAt);
                  try { localStorage.setItem('alchemy_last_saved_at', savedAt); } catch { /* Informational only. */ }
                }
              }}
              className="shrink-0 rounded-lg border border-[#9A3412]/30 px-3 py-1.5 text-xs font-semibold hover:bg-[#FFEDD5]"
            >
              Opnieuw proberen
            </button>
          </div>
        </div>
      )}

      {/* Global navigation, available everywhere. The app opens on Vandaag. */}
      {(
        <Navigation
          currentTab={currentTab}
          onSelectTab={(tab) => {
            if (tab === 'mariluna') setActiveWorld('mariluna');
            else if (tab === 'prive') setActiveWorld('personal');
            setCurrentTab(tab);
          }}
          activeWorld={activeWorld}
          onSelectWorld={setActiveWorld}
          onOpenAssistant={() => setIsAssistantOpen(true)}
          isAssistantOpen={isAssistantOpen}
          unreadNotificationCount={unreadNotificationCount}
          onOpenNotifications={() => setIsNotificationCenterOpen(true)}
          securityLevel={securityLevel}
          isSensitiveUnlocked={isSensitiveUnlocked}
          onLockApp={handleLockApp}
          lang={userLang}
        />
      )}

      {/* Main Content Area */}
      {cloudSync.conflict && (
        <CloudConflictDialog conflict={cloudSync.conflict} onChoose={(choice) => { void cloudSync.resolveConflict(choice); }} />
      )}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 pb-36 lg:pb-16">
        {currentTab === 'today' && (
          <TodayView
            tasks={state.tasks}
            events={state.calendarEvents}
            today={todayKey}
            activeWorld={activeWorld}
            restDay={new Date().getDay() === 0}
            checkIn={todayCheckInForView}
            onCheckIn={(energy) => handleSaveDailyCheckIn({ ...(todayCheckInForView || { id: `checkin-${Date.now()}`, date: getLocalDateString() }), energy, timestamp: new Date().toISOString() } as DailyCheckIn)}
            onOpenCheckInDetails={() => { setCheckInDate(undefined); setIsMorningModalOpen(true); }}
            onToggleTask={handleToggleTask}
            onMoveTask={moveTaskForward}
            lifeReminder={dueLifeReminders(todayKey, state.lifeReminders, activeWorld === 'all' ? undefined : activeWorld)[0] || null}
            onLifeReminder={(action) => {
              const r = dueLifeReminders(todayKey, state.lifeReminders, activeWorld === 'all' ? undefined : activeWorld)[0];
              if (!r) return;
              if (action === 'plan') {
                handleSaveTask({
                  id: `t-life-${Date.now()}`, title: r.taskTitle, description: '', realm: r.realm, category: 'admin',
                  priority: r.daysLeft <= 7 ? 'high' : 'medium', dueDate: reminderTaskDate(todayKey, r.deadline),
                  estimatedDuration: 60, recurring: 'none', status: 'todo', subtasks: [], createdAt: new Date().toISOString(),
                } as Task);
              }
              setState((prev) => {
                const lr = prev.lifeReminders || {};
                if (action === 'off') return { ...prev, lifeReminders: { ...lr, off: [...(lr.off || []), r.id] } };
                if (action === 'later') return { ...prev, lifeReminders: { ...lr, snooze: { ...(lr.snooze || {}), [r.cycleKey]: snoozeUntil(todayKey) } } };
                return { ...prev, lifeReminders: { ...lr, handled: { ...(lr.handled || {}), [r.cycleKey]: action === 'plan' ? 'planned' : 'done' } } };
              });
            }}
            onMoveTasks={(ids) => ids.forEach(moveTaskForward)}
            waterBottles={bodyForToday.waterBottles}
            waterTarget={bodyForToday.waterTarget}
            steps={activeWorld === 'mariluna' ? undefined : bodyForToday.steps}
            onAddWater={() => setState((prev) => ({ ...prev, wellbeing: { ...prev.wellbeing, waterTracker: addWaterBottles(prev.wellbeing.waterTracker, getLocalDateString(), 1) } }))}
            tarot={todayRitual?.tarot}
            onDrawCard={drawRitualCard}
            ritual={
              <DailyRitualCard
                key={todayKey}
                hour={new Date().getHours()}
                ritual={todayRitual}
                intention={todayIntentionPersonal}
                energy={todayEnergy}
                streak={ritualStreak(dailyRituals, state.intentions || [], todayKey)}
                onDrawCard={drawRitualCard}
                onSaveIntention={(text) => handleSaveIntention(text, 'personal')}
                onCompleteIntention={() => todayIntentionPersonal && handleCompleteIntention(todayIntentionPersonal.id)}
                onSaveEvening={saveRitualEvening}
              />
            }
            shiftedNote={shiftedNote}
            reviewInvite={reviewInvite}
            onOpenReview={() => openWeekReview(reviewInvite ?? undefined)}
            onOpenWeek={() => setCurrentTab('week')}
          />
        )}

        {currentTab === 'week' && (
          <WeekView
            tasks={state.tasks}
            events={state.calendarEvents}
            today={todayKey}
            activeWorld={activeWorld}
            planCard={
              <WeekPlanCard
                key={`${todayKey}-${activeWorld}`}
                autoPlan
                tasks={state.tasks}
                projects={state.projects}
                events={state.calendarEvents}
                schedule={workSchedule}
                activeWorld={activeWorld}
                today={getLocalDateString()}
                onApply={(items) => setState((prev) => ({ ...prev, tasks: applyPlan(prev.tasks, items) }))}
              />
            }
            weekChoices={weekChoices}
            onToggleChoice={(i) => weekChoices && toggleWeekChoice(weekChoices.weekKey, i)}
            onToggleTask={handleToggleTask}
            onOpenTasks={() => setCurrentTab('tasks')}
            onOpenCalendar={() => setCurrentTab('calendar')}
          />
        )}

        {currentTab === 'tasks' && (
          <TasksView
            tasks={state.tasks}
            goals={state.goals}
            projects={state.projects}
            activeWorld={activeWorld}
            onToggleTask={handleToggleTask}
            onSaveTask={handleSaveTask}
            onDeleteTask={handleDeleteTask}
          />
        )}


        {currentTab === 'calendar' && (
          <CalendarView
            events={state.calendarEvents}
            tasks={state.tasks}
            onToggleTask={handleToggleTask}
            lifeProfile={state.lifeProfile}
            activeWorld={activeWorld}
            onAddEvent={handleAddCalendarEvent}
            integrations={state.integrations}
            onDeleteEvent={handleDeleteCalendarEvent}
            onRequestCalendarWrite={async () => {
              try {
                const auth = await googleSignInForService([CALENDAR_EVENTS_SCOPE], 'calendar');
                const ok = auth.grantedScopes.includes(CALENDAR_EVENTS_SCOPE);
                if (ok) setState((prev) => ({ ...prev, integrations: { ...prev.integrations, calendar: { ...prev.integrations.calendar, readOnly: false } } }));
                return ok;
              } catch {
                return false;
              }
            }}
          />
        )}

        {currentTab === 'mariluna' && (
          <MarilunaHubView
            lifeReminders={state.lifeReminders}
            onUpdateLifeReminders={(next) => setState((prev) => ({ ...prev, lifeReminders: next }))}
            initialSubTab={launchTarget === 'braindump' ? 'brainstorm' : undefined}
            cycleHint={getMarilunaCycleHint(state.cycleProfile, getLocalCalendarDateString())}
            contentPlan={state.contentPlan}
            onAddContentPost={handleAddContentPost}
            onUpdateContentPlan={(plan) => setState((prev) => ({ ...prev, contentPlan: plan }))}
            projects={state.projects}
            onSaveProject={handleSaveProject}
            onDeleteProject={handleDeleteProject}
            tasks={state.tasks}
            onToggleTask={handleToggleTask}
            onSaveTask={handleSaveTask}
            ideas={state.ideas}
            onSaveIdea={handleSaveIdea}
            onArchiveIdea={handleArchiveIdea}
            onDeleteIdea={handleDeleteIdea}
            onConvertToProject={handleConvertToProject}
            goals={state.goals}
            onSaveGoal={handleSaveGoal}
            onDeleteGoal={handleDeleteGoal}
            onToggleMilestone={handleToggleMilestone}
            offerings={state.marilunaOfferings}
            onUpdateOfferings={(offerings) => setState((prev) => ({ ...prev, marilunaOfferings: offerings }))}
            compass={state.marilunaCompass}
            energy={state.marilunaEnergy}
            onUpdateEnergy={(energy) => setState((prev) => ({ ...prev, marilunaEnergy: energy }))}
            onUpdateCompass={(compass) => setState((prev) => ({ ...prev, marilunaCompass: compass }))}
            onOpenAssistantWithPrompt={openAssistantWithPrompt}
            lang={state.foundation?.aboutYou?.preferredLanguage || 'nl'}
          />
        )}

        {(currentTab === 'prive' || currentTab === 'mylife' || currentTab === 'meals' || currentTab === 'nutrition') && (
          <PriveDomainView
            lifeReminders={state.lifeReminders}
            onUpdateLifeReminders={(next) => setState((prev) => ({ ...prev, lifeReminders: next }))}
            onOpenCheckIn={(date?: string) => { setCheckInDate(date); setIsMorningModalOpen(true); }}
            weekReviews={weekReviews}
            dailyRituals={dailyRituals}
            intentions={state.intentions || []}
            onOpenWeekReview={openWeekReview}
            initialSubTab={currentTab === 'meals' || currentTab === 'nutrition' ? 'nutrition' : launchTarget === 'weegschaal' ? 'wellbeing' : 'overview'}
            lifeProfile={state.lifeProfile}
            onUpdateProfile={handleUpdateProfile}
            personalStyle={state.personalStyle}
            onUpdateStyle={(style) => setState((prev) => ({ ...prev, personalStyle: style }))}
            nutrition={state.nutrition}
            onUpdateNutrition={(nutrition) => setState((prev) => ({ ...prev, nutrition }))}
            cycleProfile={state.cycleProfile}
            onUpdateCycleProfile={handleUpdateCycleProfile}
            dailyCheckIns={state.dailyCheckIns}
            onSaveDailyCheckIn={handleSaveDailyCheckIn}
            ideas={state.ideas}
            onSaveIdea={handleSaveIdea}
            onArchiveIdea={handleArchiveIdea}
            onDeleteIdea={handleDeleteIdea}
            tasks={state.tasks}
            onToggleTask={handleToggleTask}
            onSaveTask={handleSaveTask}
            onDeleteTask={handleDeleteTask}
            calendarEvents={state.calendarEvents}
            onAddCalendarEvent={handleAddCalendarEvent}
            wellbeing={state.wellbeing}
            onUpdateWellbeing={(updater) =>
              setState((prev) => ({ ...prev, wellbeing: updater(prev.wellbeing) }))
            }
            goals={state.goals}
            onSaveGoal={handleSaveGoal}
            onDeleteGoal={handleDeleteGoal}
            onToggleMilestone={handleToggleMilestone}
            onOpenAssistantWithPrompt={openAssistantWithPrompt}
            onSelectTab={setCurrentTab}
            lang={state.foundation?.aboutYou?.preferredLanguage || 'nl'}
            foodProfile={state.foundation?.foodProfile}
            personalBasics={{
              age: state.foundation?.patzIdentity?.age,
              heightMeters: state.foundation?.patzIdentity?.heightMeters,
              weightKg: state.foundation?.wellbeing?.currentWeightKg,
            }}
            onUpdateFoodProfile={(foodProfile) =>
              setState((prev) => ({
                ...prev,
                foundation: { ...prev.foundation, foodProfile },
              }))
            }
            foundationStyling={state.foundation?.personalStyling}
            onUpdateFoundationStyling={(styling) =>
              setState((prev) => ({
                ...prev,
                foundation: { ...prev.foundation, personalStyling: styling },
              }))
            }
            integrations={state.integrations}
          />
        )}

        {currentTab === 'cycle' && (
          <PriveDomainView
            lifeReminders={state.lifeReminders}
            onUpdateLifeReminders={(next) => setState((prev) => ({ ...prev, lifeReminders: next }))}
            onOpenCheckIn={(date?: string) => { setCheckInDate(date); setIsMorningModalOpen(true); }}
            weekReviews={weekReviews}
            dailyRituals={dailyRituals}
            intentions={state.intentions || []}
            onOpenWeekReview={openWeekReview}
            initialSubTab="rhythm"
            lifeProfile={state.lifeProfile}
            onUpdateProfile={handleUpdateProfile}
            personalStyle={state.personalStyle}
            onUpdateStyle={(style) => setState((prev) => ({ ...prev, personalStyle: style }))}
            nutrition={state.nutrition}
            onUpdateNutrition={(nutrition) => setState((prev) => ({ ...prev, nutrition }))}
            cycleProfile={state.cycleProfile}
            onUpdateCycleProfile={handleUpdateCycleProfile}
            dailyCheckIns={state.dailyCheckIns}
            onSaveDailyCheckIn={handleSaveDailyCheckIn}
            ideas={state.ideas}
            onSaveIdea={handleSaveIdea}
            onArchiveIdea={handleArchiveIdea}
            tasks={state.tasks}
            onToggleTask={handleToggleTask}
            onSaveTask={handleSaveTask}
            onDeleteTask={handleDeleteTask}
            calendarEvents={state.calendarEvents}
            onAddCalendarEvent={handleAddCalendarEvent}
            wellbeing={state.wellbeing}
            onUpdateWellbeing={(updater) =>
              setState((prev) => ({ ...prev, wellbeing: updater(prev.wellbeing) }))
            }
            goals={state.goals}
            onSaveGoal={handleSaveGoal}
            onDeleteGoal={handleDeleteGoal}
            onToggleMilestone={handleToggleMilestone}
            onOpenAssistantWithPrompt={openAssistantWithPrompt}
            onSelectTab={setCurrentTab}
            lang={state.foundation?.aboutYou?.preferredLanguage || 'nl'}
            foodProfile={state.foundation?.foodProfile}
            personalBasics={{
              age: state.foundation?.patzIdentity?.age,
              heightMeters: state.foundation?.patzIdentity?.heightMeters,
              weightKg: state.foundation?.wellbeing?.currentWeightKg,
            }}
            onUpdateFoodProfile={(foodProfile) =>
              setState((prev) => ({
                ...prev,
                foundation: { ...prev.foundation, foodProfile },
              }))
            }
            foundationStyling={state.foundation?.personalStyling}
            onUpdateFoundationStyling={(styling) =>
              setState((prev) => ({
                ...prev,
                foundation: { ...prev.foundation, personalStyling: styling },
              }))
            }
            integrations={state.integrations}
          />
        )}

        {currentTab === 'wellbeing' && (
          <PriveDomainView
            lifeReminders={state.lifeReminders}
            onUpdateLifeReminders={(next) => setState((prev) => ({ ...prev, lifeReminders: next }))}
            onOpenCheckIn={(date?: string) => { setCheckInDate(date); setIsMorningModalOpen(true); }}
            weekReviews={weekReviews}
            dailyRituals={dailyRituals}
            intentions={state.intentions || []}
            onOpenWeekReview={openWeekReview}
            initialSubTab="wellbeing"
            lifeProfile={state.lifeProfile}
            onUpdateProfile={handleUpdateProfile}
            personalStyle={state.personalStyle}
            onUpdateStyle={(style) => setState((prev) => ({ ...prev, personalStyle: style }))}
            nutrition={state.nutrition}
            onUpdateNutrition={(nutrition) => setState((prev) => ({ ...prev, nutrition }))}
            cycleProfile={state.cycleProfile}
            onUpdateCycleProfile={handleUpdateCycleProfile}
            dailyCheckIns={state.dailyCheckIns}
            onSaveDailyCheckIn={handleSaveDailyCheckIn}
            ideas={state.ideas}
            onSaveIdea={handleSaveIdea}
            onArchiveIdea={handleArchiveIdea}
            tasks={state.tasks}
            onToggleTask={handleToggleTask}
            onSaveTask={handleSaveTask}
            onDeleteTask={handleDeleteTask}
            calendarEvents={state.calendarEvents}
            onAddCalendarEvent={handleAddCalendarEvent}
            wellbeing={state.wellbeing}
            onUpdateWellbeing={(updater) =>
              setState((prev) => ({ ...prev, wellbeing: updater(prev.wellbeing) }))
            }
            goals={state.goals}
            onSaveGoal={handleSaveGoal}
            onDeleteGoal={handleDeleteGoal}
            onToggleMilestone={handleToggleMilestone}
            onOpenAssistantWithPrompt={openAssistantWithPrompt}
            onSelectTab={setCurrentTab}
            lang={state.foundation?.aboutYou?.preferredLanguage || 'nl'}
            foodProfile={state.foundation?.foodProfile}
            personalBasics={{
              age: state.foundation?.patzIdentity?.age,
              heightMeters: state.foundation?.patzIdentity?.heightMeters,
              weightKg: state.foundation?.wellbeing?.currentWeightKg,
            }}
            onUpdateFoodProfile={(foodProfile) =>
              setState((prev) => ({
                ...prev,
                foundation: { ...prev.foundation, foodProfile },
              }))
            }
            foundationStyling={state.foundation?.personalStyling}
            onUpdateFoundationStyling={(styling) =>
              setState((prev) => ({
                ...prev,
                foundation: { ...prev.foundation, personalStyling: styling },
              }))
            }
            integrations={state.integrations}
          />
        )}

        {(currentTab === 'settings' || currentTab === 'integrations' || currentTab === 'jarvis-settings') && (
          <SettingsView
            key={currentTab}
            initialTab={currentTab === 'integrations' ? 'integrations' : currentTab === 'jarvis-settings' ? 'memory' : 'foundation'}
            onOpenSetupWizard={() => setIsSetupWizardOpen(true)}
            memories={state.memories}
            lastSavedAt={lastSavedAt}
            lastBackupAt={lastBackupAt}
            cloudSync={{ status: cloudSync.status, lastSyncedAt: cloudSync.lastSyncedAt, onSyncNow: () => { void cloudSync.syncNow(); } }}
            onAddMemory={handleAddMemory}
            onDeleteMemory={handleDeleteMemory}
            onUpdateMemories={handleUpdateMemories}
            onExportData={handleExportData}
            onImportData={handleImportData}
            onResetData={handleResetData}
            notificationSettings={state.notificationSettings}
            onUpdateNotificationSettings={handleUpdateNotificationSettings}
            cycleProfile={state.cycleProfile}
            foundation={state.foundation}
            onUpdateFoundation={handleUpdateFoundation}
            wellbeingState={state.wellbeing}
            integrations={state.integrations}
            onSyncCalendarEvents={handleSyncCalendarEvents}
            onUpdateIntegrations={(updater) =>
              setState((prev) => {
                const nextState = {
                  ...prev,
                  integrations: updater(prev.integrations || DEFAULT_INTEGRATIONS_STATE),
                };
                saveState(nextState);
                return nextState;
              })
            }
          />
        )}

      </main>

      {/* Notification Center Modal */}
      <NotificationCenterModal
        isOpen={isNotificationCenterOpen}
        onClose={() => setIsNotificationCenterOpen(false)}
        notifications={state.notifications || []}
        settings={state.notificationSettings}
        onUpdateSettings={handleUpdateNotificationSettings}
        onMarkAsRead={handleDismissNotification}
        onDismissNotification={handleDismissNotification}
        onMarkAllAsRead={handleMarkAllNotificationsRead}
        onMarkAllRead={handleMarkAllNotificationsRead}
        onClearAll={handleClearAllNotifications}
        onNavigateTab={(tab) => {
          // Older notifications may point to pages that no longer exist.
          const legacy: Record<string, string> = { ideas: 'mariluna', goals: 'prive', security: 'settings', mylife: 'prive' };
          setCurrentTab((legacy[tab] || tab) as typeof currentTab);
        }}
        onOpenAssistantWithPrompt={openAssistantWithPrompt}
      />

      {/* Global Quick Capture: available from every working area */}
      {(
        <button
          type="button"
          onClick={() => {
            setQuickRealm(currentTab === 'mariluna' ? 'mariluna' : currentTab === 'prive' ? 'personal' : activeWorld === 'mariluna' ? 'mariluna' : 'personal');
            setQuickKind('task');
            setIsQuickTaskModalOpen(true);
          }}
          className="fixed left-4 bottom-20 lg:bottom-6 z-30 flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--surface-raised)] px-4 py-3 text-xs font-medium text-[var(--text-primary)] shadow-xl transition hover:-translate-y-0.5 hover:border-[var(--accent-secondary)]"
          aria-label="Snel vastleggen"
        >
          <span className="text-base leading-none">＋</span>
          <span className="hidden sm:inline">Snel vastleggen</span>
        </button>
      )}

      {/* Floating Action Button for AI Strategic Partner on mobile */}
      <button
        onClick={() => setIsAssistantOpen(true)}
        id="mobile-fab-assistant"
        className="lg:hidden fixed right-4 bottom-18 z-30 p-3 rounded-full bg-[#2C2825] text-[#F9F7F2] shadow-xl border border-[#C5A880]/30 hover:scale-105 active:scale-95 transition cursor-pointer"
        title="Open JARVIS Strategic Partner"
      >
        <Sparkles className="w-5 h-5 text-[#C5A880]" />
      </button>

      {/* Central Strategic Partner AI Drawer */}
      <AIAssistantDrawer
        workLine={workContextLine(workSchedule, todayKey)}
        isOpen={isAssistantOpen}
        onClose={() => {
          setIsAssistantOpen(false);
          setActiveContextItem(null);
        }}
        onOpenSecuritySettings={() => { setIsAssistantOpen(false); setCurrentTab('jarvis-settings'); }}
        messages={state.chatHistory}
        onAddMessage={handleAddAssistantMessage}
        tasks={state.tasks}
        goals={state.goals}
        ideas={state.ideas}
        projects={state.projects}
        calendarEvents={state.calendarEvents}
        contentPlan={state.contentPlan}
        offerings={state.marilunaOfferings}
        lifeProfile={state.lifeProfile}
        memories={state.memories}
        activeWorld={activeWorld}
        onExecuteAction={handleExecuteAssistantAction}
        onSaveToProject={(projectId, text) => setState((prev) => ({
          ...prev,
          projects: prev.projects.map((pr) => pr.id === projectId
            ? { ...pr, jarvisNotes: [...(pr.jarvisNotes || []), { id: `jn-${Date.now()}`, text, createdAt: new Date().toISOString() }], updatedAt: new Date().toISOString() }
            : pr),
        }))}
        wellbeing={state.wellbeing}
foodProfile={state.foundation?.foodProfile}
        nutrition={state.nutrition}
        personalStyle={state.personalStyle}
                dailyCheckIns={state.dailyCheckIns}
        cycleProfile={state.cycleProfile}
        intentions={state.intentions}
        activeContextItem={activeContextItem}
      />

      {/* Universal Quick Capture */}
      {isQuickTaskModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-1)] p-5 shadow-2xl">
            <div className="mb-4">
              <p className={`text-[10px] uppercase tracking-[0.2em] ${quickRealm === 'mariluna' ? 'text-[#D1A9B9]' : 'text-[#A2A36B]'}`}>Alchemy · Quick Capture</p>
              <h3 className="mt-1 font-serif text-2xl text-[var(--text-primary)]">Leg het even vast</h3>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">Eerst bewaren, later verfijnen.</p>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const title = quickTitle.trim();
                if (!title) return;
                const id = Date.now();
                const today = getLocalDateString();
                if (quickKind === 'idea' || quickKind === 'note') {
                  handleSaveIdea({
                    id: 'i-' + id,
                    title,
                    content: quickDetails.trim(),
                    realm: quickRealm,
                    category: quickKind === 'note' ? 'note' : 'quick-capture',
                    status: 'raw',
                    createdAt: today,
                    lastRevisitedAt: today,
                  });
                } else if (quickKind === 'appointment') {
                  handleAddCalendarEvent({
                    id: 'evt-' + id,
                    title,
                    date: quickDate,
                    startTime: quickStartTime,
                    endTime: (() => {
                      const [hours, minutes] = quickStartTime.split(':').map(Number);
                      const total = hours * 60 + minutes + 60;
                      return String(Math.floor(total / 60) % 24).padStart(2, '0') + ':' + String(total % 60).padStart(2, '0');
                    })(),
                    realm: quickRealm,
                    type: 'appointment',
                    notes: quickDetails.trim(),
                  });
                } else {
                  handleSaveTask({
                    id: 't-' + id,
                    title,
                    description: quickDetails.trim(),
                    realm: quickRealm,
                    category: quickRealm === 'mariluna' ? 'business' : 'personal',
                    priority: quickKind === 'reminder' ? 'high' : 'medium',
                    dueDate: quickDate,
                    estimatedDuration: 30,
                    recurring: 'none',
                    status: 'todo',
                    subtasks: [],
                    createdAt: today,
                  });
                }
                setQuickTitle('');
                setQuickDetails('');
                setQuickKind('task');
                setQuickDate(today);
                setIsQuickTaskModalOpen(false);
              }}
              className="space-y-4"
            >
              <div className="grid grid-cols-3 gap-2">
                {([
                  ['task', 'Taak'],
                  ['reminder', 'Herinnering'],
                  ['idea', 'Idee'],
                  ['note', 'Notitie'],
                  ['appointment', 'Afspraak'],
                ] as const).map(([kind, label]) => (
                  <button key={kind} type="button" onClick={() => setQuickKind(kind)}
                    className={`rounded-lg border px-2 py-2 text-xs transition ${quickKind === kind ? 'border-[var(--accent-secondary)] bg-[var(--surface-raised)] text-[var(--text-primary)]' : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'}`}>
                    {label}
                  </button>
                ))}
              </div>
              <input type="text" required autoFocus value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                placeholder={quickKind === 'appointment' ? 'Waarvoor is de afspraak?' : 'Wat wil je vastleggen?'}
                className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-2)] px-3.5 py-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]" />
              <textarea value={quickDetails} onChange={(e) => setQuickDetails(e.target.value)}
                placeholder={quickKind === 'note' ? 'Je notitie…' : 'Extra context (optioneel)'}
                rows={3} className="w-full resize-y rounded-xl border border-[var(--border-strong)] bg-[var(--surface-2)] px-3.5 py-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]" />
              {(quickKind === 'task' || quickKind === 'reminder' || quickKind === 'appointment') && (
                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1 text-[11px] text-[var(--text-secondary)]">
                    <span>Datum</span>
                    <input type="date" value={quickDate} onChange={(e) => setQuickDate(e.target.value)}
                      className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-2)] px-2 py-2 text-xs text-[var(--text-primary)]" />
                  </label>
                  {quickKind === 'appointment' && <label className="space-y-1 text-[11px] text-[var(--text-secondary)]">
                    <span>Startuur</span>
                    <input type="time" value={quickStartTime} onChange={(e) => setQuickStartTime(e.target.value)}
                      className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-2)] px-2 py-2 text-xs text-[var(--text-primary)]" />
                  </label>}
                </div>
              )}
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setQuickRealm('personal')}
                  className={`flex-1 rounded-lg border py-2 text-xs transition ${quickRealm === 'personal' ? 'border-[#39776D] bg-[#172F2B] text-[#E8DCC7]' : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'}`}>Privé</button>
                <button type="button" onClick={() => setQuickRealm('mariluna')}
                  className={`flex-1 rounded-lg border py-2 text-xs transition ${quickRealm === 'mariluna' ? 'border-[#873F5B] bg-[#321F32] text-[#E8DCC7]' : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'}`}>Mariluna</button>
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button type="button" onClick={() => setIsQuickTaskModalOpen(false)}
                  className="rounded-lg px-3 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-2)]">Annuleren</button>
                <button type="submit" className={`rounded-lg px-4 py-2 text-xs font-semibold text-[#E8DCC7] hover:brightness-110 ${quickRealm === 'mariluna' ? 'bg-[#873F5B]' : 'bg-[#245047]'}`}>Bewaren</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <GarmentCheckToast onOpen={openStylingCheck} />
      {reviewSheet && (
        <WeekReviewSheet
          range={reviewSheet.range}
          today={getLocalDateString()}
          existing={reviewSheet.existing}
          previous={weekReviews.filter((w) => w.weekKey < reviewSheet.range.weekKey).sort((a, b) => b.weekKey.localeCompare(a.weekKey))[0]}
          data={{
            checkIns: state.dailyCheckIns || [],
            water: state.wellbeing.waterTracker,
            foodLog: state.nutrition?.foodLog,
            movement: state.wellbeing.movementHistory || [],
            progressLogs: state.wellbeing.progressLogs || [],
            tasks: state.tasks,
            goals: state.goals,
            ideas: state.ideas,
          }}
          onSave={saveWeekReview}
          onClose={() => setReviewSheet(null)}
        />
      )}

      {/* Morning Check-In Modal on first daily app launch */}
      {isMorningModalOpen && (
        <CheckInModal
          onClose={handleDismissMorningModal}
          onSave={handleSaveDailyCheckIn}
          date={checkInDate}
          existing={checkInOn(state.dailyCheckIns || [], checkInDate || getLocalDateString())}
          todayIntention={(state.intentions || []).find((i) => i.date === getLocalDateString())}
        />
      )}
    </div>
  );
}
