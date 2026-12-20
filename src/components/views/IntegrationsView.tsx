import React, { useState } from 'react';
import {
  Calendar,
  Bell,
  AlertCircle,
  RefreshCw,
  ExternalLink,
  Smartphone,
  Check,
  X,
} from 'lucide-react';
import {
  IntegrationsState,
  Language,
  IntegrationConnectionStatus,
  CalendarEvent,
} from '../../types';
import { IntegrationsService } from '../../lib/integrationsService';

import {
  googleSignInForService,
  fetchRealCalendarEventsFromApi,
  getCachedAccessToken,
  revokeGoogleAccessToken,
} from '../../lib/googleAuthService';

interface IntegrationsViewProps {
  integrations: IntegrationsState;
  onUpdateIntegrations: (updater: (prev: IntegrationsState) => IntegrationsState) => void;
  onSyncCalendarEvents?: (events: CalendarEvent[]) => void;
  lang?: Language;
  onNavigateToNotifications?: () => void;
}

const CALENDAR_EVENTS_SCOPE = 'https://www.googleapis.com/auth/calendar.events';

export const IntegrationsView: React.FC<IntegrationsViewProps> = ({
  integrations,
  onUpdateIntegrations,
  onSyncCalendarEvents,
  lang = 'nl',
  onNavigateToNotifications,
}) => {
  const isNl = lang === 'nl';
  const [syncingService, setSyncingService] = useState<string | null>(null);
  const [testNotificationSent, setTestNotificationSent] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Connection modals / dialogs

  const getStatusBadge = (status: IntegrationConnectionStatus, customLabel?: string) => {
    switch (status) {
      case 'connected':
      case 'synced':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-[#E8EFE9] text-[#2D5A3C] border border-[#D0E2D4]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#2D5A3C] animate-pulse" />
            {customLabel || (isNl ? 'Verbonden' : 'Connected')}
          </span>
        );
      case 'connecting':
      case 'syncing':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-[#EBF3FA] text-[#1E5285] border border-[#D0E2F5]">
            <RefreshCw className="w-3.5 h-3.5 text-[#1E5285] animate-spin" />
            {status === 'connecting'
              ? (isNl ? 'Verbinden...' : 'Connecting...')
              : (isNl ? 'Synchroniseren...' : 'Syncing...')}
          </span>
        );
      case 'needs_attention':
      case 'authentication_expired':
      case 'sync_error':
      case 'permission_denied':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-[#FBF2E6] text-[#8C5D23] border border-[#F0DFCA]">
            <AlertCircle className="w-3.5 h-3.5 text-[#8C5D23]" />
            {customLabel ||
              (status === 'authentication_expired'
                ? (isNl ? 'Authenticatie verlopen' : 'Auth expired')
                : status === 'permission_denied'
                ? (isNl ? 'Toegang geweigerd' : 'Permission denied')
                : status === 'sync_error'
                ? (isNl ? 'Fout bij synchroniseren' : 'Sync error')
                : (isNl ? 'Aandacht vereist' : 'Needs attention'))}
          </span>
        );
      case 'unavailable':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-[var(--surface-2)] text-[var(--text-secondary)] border border-[#E3DDCF]">
            <Smartphone className="w-3.5 h-3.5 text-[var(--text-muted)]" />
            {customLabel || (isNl ? 'Niet beschikbaar op dit platform' : 'Not available on platform')}
          </span>
        );
      case 'disconnected':
      case 'not_connected':
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-[var(--surface-1)] text-[var(--text-muted)] border border-[var(--border-subtle)]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#B5ACA0]" />
            {customLabel || (isNl ? 'Niet verbonden' : 'Not connected')}
          </span>
        );
    }
  };

  const handleConnectCalendar = async () => {
    setAuthError(null);
    setSyncingService('calendar');
    try {
      onUpdateIntegrations((prev) => ({
        ...prev,
        calendar: { ...prev.calendar, status: 'connecting' },
      }));

      const authRes = await googleSignInForService([CALENDAR_EVENTS_SCOPE], 'calendar');

      if (!authRes || !authRes.accessToken) {
        throw new Error('OAuth authenticatie is niet voltooid.');
      }

      const { accountEmail, totalEventsCount, events } =
        await fetchRealCalendarEventsFromApi(authRes.accessToken);

      if (onSyncCalendarEvents && events) {
        onSyncCalendarEvents(events);
      }

      const now = new Date().toISOString();
      onUpdateIntegrations((prev) => ({
        ...prev,
        calendar: {
          ...prev.calendar,
          status: 'connected',
          accountEmail: accountEmail || authRes.email,
          lastSync: now,
          // Writing needs the events scope; without it Alchemy only reads.
          readOnly: !authRes.grantedScopes.includes(CALENDAR_EVENTS_SCOPE),
          syncedEventsCount: totalEventsCount,
          isPatriciaOnlySchedule: true,
          error: undefined,
        },
      }));

    } catch (err: any) {
      console.warn('Google Calendar OAuth error:', err);
      const isAuthClosed = err?.message?.includes('geannuleerd') || err?.message?.includes('closed');
      const isAuthExpired = err?.message === 'AUTHENTICATION_EXPIRED';

      const userFacingErr = isAuthClosed
        ? 'Inlogvenster geannuleerd.'
        : isAuthExpired
        ? 'Authenticatie verlopen.'
        : err?.message || 'Authenticatie met Google Calendar mislukt.';

      setAuthError(userFacingErr);
      onUpdateIntegrations((prev) => ({
        ...prev,
        calendar: {
          ...prev.calendar,
          status: isAuthExpired ? 'authentication_expired' : 'not_connected',
          error: userFacingErr,
        },
      }));
    } finally {
      setSyncingService(null);
    }
  };

  const handleDisconnectCalendar = async () => {
    setSyncingService('calendar');
    await revokeGoogleAccessToken('calendar');
    if (onSyncCalendarEvents) {
      onSyncCalendarEvents([]);
    }
    onUpdateIntegrations((prev) => ({
      ...prev,
      calendar: {
        ...prev.calendar,
        status: 'not_connected',
        accountEmail: undefined,
        lastSync: undefined,
        syncedEventsCount: 0,
        error: undefined,
      },
    }));
    setSyncingService(null);
  };

  const handleSyncCalendar = async () => {
    setAuthError(null);
    setSyncingService('calendar');
    try {
      let token = getCachedAccessToken('calendar');
      let grantedWrite: boolean | undefined;
      if (!token) {
        const authRes = await googleSignInForService([CALENDAR_EVENTS_SCOPE], 'calendar');
        token = authRes.accessToken;
        grantedWrite = authRes.grantedScopes.includes(CALENDAR_EVENTS_SCOPE);
      }

      const { accountEmail, totalEventsCount, events } =
        await fetchRealCalendarEventsFromApi(token);

      if (onSyncCalendarEvents && events) {
        onSyncCalendarEvents(events);
      }

      const now = new Date().toISOString();
      onUpdateIntegrations((prev) => ({
        ...prev,
        calendar: {
          ...prev.calendar,
          status: 'connected',
          accountEmail: accountEmail || prev.calendar.accountEmail,
          lastSync: now,
          readOnly: grantedWrite === undefined ? prev.calendar.readOnly : !grantedWrite,
          syncedEventsCount: totalEventsCount,
          error: undefined,
        },
      }));

    } catch (err: any) {
      console.warn('Calendar sync error:', err);
      const isAuthExpired = err?.message === 'AUTHENTICATION_EXPIRED';
      setAuthError('Synchronisatie mislukt. Log opnieuw in bij Google Calendar.');
      onUpdateIntegrations((prev) => ({
        ...prev,
        calendar: {
          ...prev.calendar,
          status: isAuthExpired ? 'authentication_expired' : 'sync_error',
          error: err?.message || 'Fout bij synchroniseren.',
        },
      }));
    } finally {
      setSyncingService(null);
    }
  };

  const handleToggleNotifications = async () => {
    const nextState = !integrations.pushNotifications.enabled;
    if (nextState && typeof window !== 'undefined' && 'Notification' in window) {
      const perm = await IntegrationsService.requestNotificationPermission();
      onUpdateIntegrations((prev) => ({
        ...prev,
        pushNotifications: {
          enabled: perm === 'granted',
          permission: perm,
        },
      }));
    } else {
      onUpdateIntegrations((prev) => ({
        ...prev,
        pushNotifications: {
          ...prev.pushNotifications,
          enabled: false,
        },
      }));
    }
  };

  const handleTestNotification = async () => {
    const success = await IntegrationsService.testPush();
    if (success) {
      setTestNotificationSent(true);
      setTimeout(() => setTestNotificationSent(false), 4000);
    }
  };

  const getNotificationStatusDetails = () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return {
        badgeStatus: 'not_connected' as const,
        label: isNl ? 'Niet ondersteund in deze omgeving' : 'Not supported in this environment',
        subtext: isNl
          ? 'De Notification API is niet beschikbaar in deze browser of omgeving.'
          : 'Notification API is not available in this context.',
      };
    }
    const perm = Notification.permission;
    if (perm === 'denied') {
      return {
        badgeStatus: 'needs_attention' as const,
        label: isNl ? 'Toestemming geweigerd in Android/Browser' : 'Permission denied in browser',
        subtext: isNl
          ? 'Geef notificatietoestemming in de site-instellingen van Android of je browser.'
          : 'Grant notification permission in your Android site settings.',
      };
    }
    if (perm === 'default') {
      return {
        badgeStatus: 'not_connected' as const,
        label: isNl ? 'Toestemming vereist' : 'Permission required',
        subtext: isNl
          ? 'Klik op "Inschakelen" om notificatietoestemming aan te vragen.'
          : 'Click "Enable" to request notification permission.',
      };
    }
    if (!integrations.pushNotifications.enabled) {
      return {
        badgeStatus: 'not_connected' as const,
        label: isNl ? 'Gepauzeerd in Alchemy' : 'Paused in Alchemy',
        subtext: isNl
          ? 'Toestemming verleend op toestel, maar notificaties gepauzeerd in Alchemy OS.'
          : 'Permission granted, but notifications paused in Alchemy OS.',
      };
    }

    const isAndroid = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);

    return {
      badgeStatus: 'connected' as const,
      label: isAndroid
        ? isNl ? 'Notificaties actief (Android ServiceWorker gereed)' : 'Notifications active (Android SW ready)'
        : isNl ? 'Notificaties actief' : 'Notifications active',
      subtext: isNl
        ? 'Echte lokale meldingen en geplande herinneringen actief met respect voor stille uren (21:00 – 08:30).'
        : 'Realtime local pings and scheduled reminders active respecting quiet hours.',
    };
  };

  const notificationStatusDetails = getNotificationStatusDetails();

  return (
    <div className="space-y-6 pb-16">
      {/* Header */}
      <div className="border-b border-[var(--border-subtle)] pb-5">
        <h1 className="font-serif text-3xl font-normal text-[var(--text-primary)]">
          Integraties & Koppelingen
        </h1>
        <p className="text-xs text-[var(--text-secondary)] mt-1 font-light max-w-2xl leading-relaxed">
          Beheer verbindingen met externe diensten. Transparante, eerlijke status met strikte scheiding tussen de Mariluna zakelijke wereld en je privéleven.
        </p>
      </div>

      {authError && (
        <div className="p-3.5 rounded-2xl bg-[#FDF2F0] border border-[#F0C9C2] text-xs text-[#A63B2B] flex items-center justify-between">
          <span>{authError}</span>
          <button
            type="button"
            onClick={() => setAuthError(null)}
            className="p-1 text-[#A63B2B] hover:opacity-80"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Integration Cards List */}
      <div className="space-y-5">
        {/* ============================================================ */}
        {/* 1. GOOGLE CALENDAR                                          */}
        {/* ============================================================ */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 sm:p-6 space-y-4 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-[var(--surface-2)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0 text-[var(--text-primary)] shadow-xs">
                <Calendar className="w-5 h-5 text-[var(--accent-secondary)]" />
              </div>
              <div>
                <div className="flex items-center gap-3">
                  <h3 className="font-serif text-lg font-medium text-[var(--text-primary)]">
                    Google Agenda
                  </h3>
                  {getStatusBadge(
                    integrations.calendar.status,
                    integrations.calendar.status === 'connected'
                      ? integrations.calendar.readOnly
                        ? (isNl ? 'Verbonden • Alleen-lezen' : 'Connected • Read-only')
                        : (isNl ? 'Verbonden • Lezen & schrijven' : 'Connected • Read & write')
                      : undefined
                  )}
                </div>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  {isNl
                    ? 'Je afspraken in Alchemy, en wat jij of Jarvis toevoegt komt ook in je Google Agenda (met ✦ ervoor).'
                    : 'Your events in Alchemy; what you or Jarvis add also goes to Google Calendar (marked ✦).'}
                </p>
                {integrations.calendar.status === 'connected' && integrations.calendar.readOnly && (
                  <p className="mt-1 text-xs text-[var(--accent-secondary)]">
                    {isNl
                      ? 'Alchemy mag nu alleen kijken. Wil je dat Jarvis ook afspraken toevoegt? Tik op Verbreken en daarna opnieuw op Verbinden, en sta toe dat Alchemy afspraken mag bewerken.'
                      : 'Read-only for now. To let Jarvis add events, disconnect and connect again, and allow editing events.'}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
              {integrations.calendar.status === 'connected' ? (
                <>
                  <button
                    type="button"
                    onClick={handleSyncCalendar}
                    disabled={syncingService === 'calendar'}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] transition cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncingService === 'calendar' ? 'animate-spin' : ''}`} />
                    <span>{isNl ? 'Synchroniseren' : 'Sync'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDisconnectCalendar}
                    className="px-3 py-1.5 rounded-xl text-xs font-medium text-[#A64A38] hover:bg-[var(--surface-2)] transition cursor-pointer"
                  >
                    {isNl ? 'Verbreken' : 'Disconnect'}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={handleConnectCalendar}
                  disabled={syncingService === 'calendar'}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--text-primary)] text-[var(--surface-1)] text-xs font-medium hover:bg-[var(--surface-raised)] transition cursor-pointer shadow-xs disabled:opacity-50"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{isNl ? 'Verbinden via Google OAuth' : 'Connect via Google OAuth'}</span>
                </button>
              )}
            </div>
          </div>

          {integrations.calendar.status === 'connected' && (
            <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--text-secondary)] pt-2 border-t border-[var(--border-subtle)]">
              <div>
                <span className="text-[var(--text-muted)]">{isNl ? 'Account:' : 'Account:'} </span>
                <span className="font-mono text-[var(--text-primary)]">{integrations.calendar.accountEmail || (isNl ? 'Gekoppeld account' : 'Connected account')}</span>
              </div>
              {integrations.calendar.lastSync && (
                <div>
                  <span className="text-[var(--text-muted)]">{isNl ? 'Laatst gesynchroniseerd:' : 'Last sync:'} </span>
                  <span>{new Date(integrations.calendar.lastSync).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* ============================================================ */}
        {/* 2. GOOGLE HEALTH CONNECT                                    */}
        {/* ============================================================ */}
        {/* Hidden until a real connection exists, so the app never suggests a live link. */}


        {/* ============================================================ */}
        {/* 4. MARILUNA INSTAGRAM                                        */}
        {/* ============================================================ */}


        {/* ============================================================ */}
        {/* 5. PUSH NOTIFICATIES                                         */}
        {/* ============================================================ */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 sm:p-6 space-y-4 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-[var(--surface-2)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0 text-[var(--text-primary)] shadow-xs">
                <Bell className="w-5 h-5 text-[var(--accent-secondary)]" />
              </div>
              <div>
                <div className="flex items-center gap-3">
                  <h3 className="font-serif text-lg font-medium text-[var(--text-primary)]">
                    Push Notificaties
                  </h3>
                  {getStatusBadge(
                    notificationStatusDetails.badgeStatus,
                    notificationStatusDetails.label
                  )}
                </div>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  {notificationStatusDetails.subtext}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
              <button
                type="button"
                onClick={handleToggleNotifications}
                className={`px-4 py-2 rounded-xl text-xs font-medium transition cursor-pointer ${
                  integrations.pushNotifications.enabled
                    ? 'bg-[var(--surface-2)] text-[var(--text-secondary)] hover:bg-[var(--border-subtle)]'
                    : 'bg-[var(--text-primary)] text-[var(--surface-1)] hover:bg-[var(--surface-raised)]'
                }`}
              >
                {integrations.pushNotifications.enabled
                  ? (isNl ? 'Uitschakelen' : 'Disable')
                  : (isNl ? 'Inschakelen' : 'Enable')}
              </button>
              {integrations.pushNotifications.enabled && (
                <button
                  type="button"
                  onClick={handleTestNotification}
                  title="Development testnotificatie"
                  className="px-3 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] transition cursor-pointer"
                >
                  {isNl ? '[DEV] Testmelding' : '[DEV] Test'}
                </button>
              )}
            </div>
          </div>

          {testNotificationSent && (
            <div className="p-3 rounded-xl bg-[#E8EFE9] border border-[#D0E2D4] text-xs text-[#2D5A3C] flex items-center gap-2">
              <Check className="w-4 h-4 text-[#2D5A3C]" />
              <span>{isNl ? 'Testmelding verzonden via browser notificatie.' : 'Test notification sent.'}</span>
            </div>
          )}
        </div>
      </div>

    </div>
  );
};
