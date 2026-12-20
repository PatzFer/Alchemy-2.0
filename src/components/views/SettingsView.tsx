import React, { useState, useEffect } from 'react';
import {
  Settings,
  Database,
  Download,
  Upload,
  Sparkles,
  AlertCircle,
  Bell,
  Clock,
  Layers,
  Link2,
} from 'lucide-react';
import {
  MemoryItem,
  Realm,
  NotificationSettings,
  CycleProfile,
  FoundationData,
  WellbeingState,
  IntegrationsState,
  CalendarEvent,
} from '../../types';
import { AppState } from '../../lib/storage';
import { requestPushPermission, sendBrowserNotification } from '../../lib/notificationEngine';
import { SecurityPrivacyCenter } from './SecurityPrivacyCenter';
import { FoundationSettingsView } from './FoundationSettingsView';
import { IntegrationsView } from './IntegrationsView';
import { MemoryManagerView } from '../brain/MemoryManagerView';
import { DEFAULT_FOUNDATION_DATA } from '../../lib/foundationDefaults';

interface SettingsViewProps {
  memories: MemoryItem[];
  onAddMemory: (memory: Partial<MemoryItem>) => void;
  onDeleteMemory: (id: string) => void;
  onUpdateMemories?: (updater: (prev: MemoryItem[]) => MemoryItem[]) => void;
  isSampleData: boolean;
  onToggleSampleData: () => void;
  onExportData: () => void;
  lastSavedAt?: string | null;
  lastBackupAt?: string | null;
  cloudSync?: { status: string; lastSyncedAt: string | null; onSyncNow: () => void };
  onImportData: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onResetData: () => void;
  notificationSettings?: NotificationSettings;
  onUpdateNotificationSettings?: (settings: NotificationSettings) => void;
  cycleProfile?: CycleProfile;
  initialTab?: 'foundation' | 'memory' | 'notifications' | 'integrations' | 'security' | 'data';
  foundation?: FoundationData;
  onUpdateFoundation?: (data: FoundationData) => void;
  wellbeingState?: WellbeingState;
  integrations?: IntegrationsState;
  onUpdateIntegrations?: (updater: (prev: IntegrationsState) => IntegrationsState) => void;
  onSyncCalendarEvents?: (events: CalendarEvent[]) => void;
  onOpenSetupWizard?: () => void;
}

const CLOUD_STATUS_LABEL: Record<string, string> = {
  off: 'Niet ingelogd',
  checking: 'Bezig met controleren…',
  synced: 'Bijgewerkt op al je toestellen',
  saving: 'Bezig met opslaan…',
  offline: 'Geen verbinding – wordt later bijgewerkt',
  unavailable: 'Nog niet actief op de server',
  conflict: 'Wacht op jouw keuze',
  error: 'Tijdelijk niet gelukt – probeert opnieuw',
};

export const SettingsView: React.FC<SettingsViewProps> = ({
  memories,
  onAddMemory,
  onDeleteMemory,
  onUpdateMemories,
  isSampleData,
  onToggleSampleData,
  onExportData,
  lastSavedAt = null,
  lastBackupAt = null,
  cloudSync,
  onImportData,
  onResetData,
  notificationSettings,
  onUpdateNotificationSettings,
  cycleProfile,
  initialTab = 'foundation',
  foundation = DEFAULT_FOUNDATION_DATA,
  onUpdateFoundation,
  wellbeingState,
  integrations,
  onUpdateIntegrations,
  onSyncCalendarEvents,
  onOpenSetupWizard,
}) => {
  const [activeTab, setActiveTab] = useState<'foundation' | 'memory' | 'notifications' | 'integrations' | 'security' | 'data'>(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);
  const [newMemoryContent, setNewMemoryContent] = useState('');
  const [newMemoryCategory, setNewMemoryCategory] = useState('Lifestyle & Energy');
  const [newMemoryRealm, setNewMemoryRealm] = useState<Realm>('personal');
  const [pushStatus, setPushStatus] = useState<string>('default');
  const [aiProvider, setAiProvider] = useState<'local-rules' | 'gemini-server' | 'openai-server'>('local-rules');
  const [aiProviderReady, setAiProviderReady] = useState<{ gemini: boolean; openai: boolean }>({ gemini: false, openai: false });
  const [aiProviderBusy, setAiProviderBusy] = useState(false);
  const [aiProviderMessage, setAiProviderMessage] = useState('');
  const [aiDomainConsent, setAiDomainConsent] = useState<{ allowPersonalDataToAI: boolean; allowMarilunaDataToAI: boolean }>({ allowPersonalDataToAI: false, allowMarilunaDataToAI: false });

  useEffect(() => {
    let cancelled = false;
    fetch('/api/security/status', { credentials: 'same-origin', cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error('Jarvis-instellingen konden niet worden geladen.');
        return response.json();
      })
      .then((data) => {
        if (cancelled) return;
        if (data.permissions?.activeAiProvider) setAiProvider(data.permissions.activeAiProvider);
        if (data.permissions) setAiDomainConsent({
          allowPersonalDataToAI: Boolean(data.permissions.allowPersonalDataToAI),
          allowMarilunaDataToAI: Boolean(data.permissions.allowMarilunaDataToAI),
        });
        setAiProviderReady({ gemini: Boolean(data.aiProviderStatus?.geminiConfigured), openai: Boolean(data.aiProviderStatus?.openAiConfigured) });
      })
      .catch(() => { if (!cancelled) setAiProviderMessage('Jarvis-instellingen zijn momenteel niet bereikbaar.'); });
    return () => { cancelled = true; };
  }, []);

  const NON_DURABLE_NOTE = ' Let op: zolang Supabase niet gekoppeld is, geldt dit tot de server herstart; daarna valt Jarvis veilig terug op de lokale privacymodus.';

  const saveAiPermissions = async (updates: Record<string, unknown>) => {
    const response = await fetch('/api/security/permissions', {
      method: 'PUT', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.success) throw new Error(result.error || 'De AI-instelling kon niet veilig worden opgeslagen.');
    return result as { success: true; durable?: boolean; permissions?: Record<string, any> };
  };

  const handleAiProviderChange = async (provider: 'local-rules' | 'gemini-server' | 'openai-server') => {
    const previous = aiProvider;
    setAiProvider(provider);
    setAiProviderBusy(true);
    setAiProviderMessage('');
    try {
      const result = await saveAiPermissions({ activeAiProvider: provider });
      setAiProvider(result.permissions?.activeAiProvider ?? provider);
      const base = provider === 'local-rules' ? 'Lokale privacyverwerking is actief.' : 'AI-providerkeuze opgeslagen. Zet hieronder de domeinen aan waarvoor Jarvis deze provider mag gebruiken.';
      setAiProviderMessage(base + (result.durable === false && provider !== 'local-rules' ? NON_DURABLE_NOTE : ''));
    } catch (error) {
      setAiProvider(previous);
      setAiProviderMessage(error instanceof Error ? error.message : 'De AI-keuze kon niet worden opgeslagen.');
    } finally { setAiProviderBusy(false); }
  };

  const handleAiDomainConsentChange = async (key: 'allowPersonalDataToAI' | 'allowMarilunaDataToAI', enabled: boolean) => {
    const label = key === 'allowPersonalDataToAI' ? 'Privé' : 'Mariluna';
    if (enabled && !window.confirm(`Jarvis mag ${label}-gegevens (taken, agenda, projecten, ideeën) naar de gekozen externe AI-provider sturen. Cyclus-, welzijns- en financiële gegevens blijven afgeschermd. Doorgaan?`)) return;
    const previous = aiDomainConsent;
    setAiDomainConsent({ ...previous, [key]: enabled });
    setAiProviderBusy(true);
    setAiProviderMessage('');
    try {
      const result = await saveAiPermissions({ [key]: enabled });
      setAiDomainConsent({
        allowPersonalDataToAI: Boolean(result.permissions?.allowPersonalDataToAI),
        allowMarilunaDataToAI: Boolean(result.permissions?.allowMarilunaDataToAI),
      });
      setAiProviderMessage(`${label}-toestemming ${enabled ? 'ingeschakeld' : 'uitgeschakeld'}.` + (result.durable === false && enabled ? NON_DURABLE_NOTE : ''));
    } catch (error) {
      setAiDomainConsent(previous);
      setAiProviderMessage(error instanceof Error ? error.message : 'De toestemming kon niet worden opgeslagen.');
    } finally { setAiProviderBusy(false); }
  };

  const isNl = foundation.aboutYou.preferredLanguage !== 'en';

  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setPushStatus(Notification.permission);
    }
  }, []);

  const handleRequestPush = async () => {
    const granted = await requestPushPermission();
    setPushStatus(granted ? 'granted' : 'denied');
    if (granted && notificationSettings && onUpdateNotificationSettings) {
      onUpdateNotificationSettings({
        ...notificationSettings,
        browserPushEnabled: true,
      });
      sendBrowserNotification(
        'P & M Alchemy',
        'Thoughtful notifications are now calibrated. We will protect your quiet hours.'
      );
    }
  };

  const handleCreateMemory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemoryContent.trim()) return;

    onAddMemory({
      id: 'm-' + Date.now(),
      category: newMemoryCategory,
      content: newMemoryContent.trim(),
      realm: newMemoryRealm,
      dateAdded: (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })(),
      importance: 'high',
      source: 'user_stated',
    });

    setNewMemoryContent('');
  };

  return (
    <div className="space-y-8 pb-16">
      {/* Header */}
      <div className="border-b border-[var(--border-subtle)] pb-5">
        <h1 className="font-serif text-3xl font-normal text-[var(--text-primary)]">
          {isNl ? 'P & M Alchemy — Instellingen' : 'P & M Alchemy — Settings'}
        </h1>
        <p className="text-xs text-[var(--text-secondary)] mt-1 font-light">
          {isNl ? 'Beheer je persoonlijke basis, Jarvis-geheugen, meldingen, koppelingen en reservekopieën.' : 'Manage your personal foundation, Jarvis memory, notifications, integrations and backups.'}
        </p>
        <p className="mt-2 text-[10px] font-medium tracking-wide text-[var(--text-muted)]">
          Alchemy 1.0.0-beta.1 · {isNl ? 'interne testversie' : 'internal test build'}
        </p>

        {onOpenSetupWizard && (
          <button
            type="button"
            onClick={onOpenSetupWizard}
            className="mt-4 inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-2)] px-4 py-2.5 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--accent-secondary)]"
          >
            <Sparkles className="h-4 w-4" />
            {isNl ? 'Start persoonlijke Alchemy-inrichting' : 'Open personal Alchemy setup'}
          </button>
        )}

        {/* Tab switch */}
        <div className="mt-5 flex items-center gap-2 text-xs flex-wrap">
          <button
            onClick={() => setActiveTab('foundation')}
            id="settings-tab-foundation"
            className={`px-3.5 py-1.5 rounded-full transition cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'foundation'
                ? 'bg-[var(--surface-raised)] text-[var(--text-primary)] border border-[var(--border-strong)] font-medium shadow-xs'
                : 'bg-[var(--surface-2)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--surface-2)]'
            }`}
          >
            <Layers className="w-3.5 h-3.5 text-[#C5A880]" />
            <span>{isNl ? 'Fundament (11 gebieden)' : 'Foundation (11 areas)'}</span>
          </button>
          <button
            onClick={() => setActiveTab('memory')}
            className={`px-3.5 py-1.5 rounded-full transition cursor-pointer ${
              activeTab === 'memory'
                ? 'bg-[var(--surface-raised)] text-[var(--text-primary)] border border-[var(--border-strong)] font-medium shadow-xs'
                : 'bg-[var(--surface-2)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--surface-2)]'
            }`}
          >
            {isNl ? `AI Geheugen (${memories.length})` : `Transparent AI Memory (${memories.length})`}
          </button>
          <button
            onClick={() => setActiveTab('notifications')}
            className={`px-3.5 py-1.5 rounded-full transition cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'notifications'
                ? 'bg-[var(--surface-raised)] text-[var(--text-primary)] border border-[var(--border-strong)] font-medium shadow-xs'
                : 'bg-[var(--surface-2)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--surface-2)]'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            <span>{isNl ? 'Meldingen & Stille Uren' : 'Smart Notifications & Quiet Hours'}</span>
          </button>
          <button
            onClick={() => setActiveTab('integrations')}
            id="settings-tab-integrations"
            className={`px-3.5 py-1.5 rounded-full transition cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'integrations'
                ? 'bg-[var(--surface-raised)] text-[var(--text-primary)] border border-[var(--border-strong)] font-medium shadow-xs'
                : 'bg-[var(--surface-2)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--surface-2)]'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>{isNl ? 'Koppelingen' : 'Integrations'}</span>
          </button>
          <button
            onClick={() => setActiveTab('data')}
            className={`px-3.5 py-1.5 rounded-full transition cursor-pointer ${
              activeTab === 'data'
                ? 'bg-[var(--surface-raised)] text-[var(--text-primary)] border border-[var(--border-strong)] font-medium shadow-xs'
                : 'bg-[var(--surface-2)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--surface-2)]'
            }`}
          >
            {isNl ? 'Gegevens & Reservekopieën' : 'Data & Backups'}
          </button>
        </div>
      </div>

      {/* Tab 0: Foundation Settings */}
      {activeTab === 'foundation' && onUpdateFoundation && (
        <FoundationSettingsView
          foundation={foundation}
          onUpdateFoundation={onUpdateFoundation}
          wellbeingState={wellbeingState}
        />
      )}

      {/* Jarvis provider selection remains available while the security centre is being redesigned. */}
      {activeTab === 'memory' && (
        <div className="mb-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-2)] p-5 space-y-3">
          <div>
            <h3 className="font-serif text-lg font-medium text-[var(--text-primary)]">Jarvis AI-verwerking</h3>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">Kies welke engine Jarvis gebruikt. Deze keuze geeft op zichzelf geen toegang tot Privé-, cyclus-, welzijns- of Mariluna-gegevens; die toestemmingen blijven afzonderlijk gelden.</p>
          </div>
          <label htmlFor="jarvis-ai-provider" className="block text-xs font-medium text-[var(--text-primary)]">AI-provider</label>
          <select id="jarvis-ai-provider" value={aiProvider} disabled={aiProviderBusy}
            onChange={(event) => handleAiProviderChange(event.target.value as 'local-rules' | 'gemini-server' | 'openai-server')}
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-1)] px-3 py-2.5 text-xs text-[var(--text-primary)] disabled:opacity-60">
            <option value="local-rules">Lokale privacymodus (geen externe AI)</option>
            <option value="gemini-server">Google Gemini {aiProviderReady.gemini ? '— serverkey gevonden' : '— serverkey niet bevestigd'}</option>
            <option value="openai-server">OpenAI {aiProviderReady.openai ? '— serverkey en model gevonden' : '— serverkey/model niet bevestigd'}</option>
          </select>
          <p className="text-[11px] text-[var(--text-secondary)]">Gemini en OpenAI worden alleen gebruikt wanneer de relevante domeintoestemming actief is. Externe AI kan promptinhoud en toegestane context ontvangen; controleer de voorwaarden en mogelijke kosten van de gekozen provider.</p>
          {aiProvider !== 'local-rules' && (
            <fieldset className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-3">
              <legend className="px-1 text-xs font-medium text-[var(--text-primary)]">Domeintoestemming</legend>
              {([
                ['allowPersonalDataToAI', 'Privé', 'Taken, agenda, projecten en ideeën uit Privé'],
                ['allowMarilunaDataToAI', 'Mariluna', 'Zakelijke taken, agenda, projecten en ideeën'],
              ] as const).map(([key, label, hint]) => (
                <label key={key} className="flex items-start gap-3 text-xs text-[var(--text-primary)]">
                  <input type="checkbox" className="mt-0.5 h-4 w-4" checked={aiDomainConsent[key]} disabled={aiProviderBusy}
                    onChange={(event) => handleAiDomainConsentChange(key, event.target.checked)} />
                  <span><span className="font-medium">{label}</span><span className="block text-[11px] text-[var(--text-secondary)]">{hint}</span></span>
                </label>
              ))}
              <p className="text-[11px] text-[var(--text-secondary)]">Cyclus-, welzijns- en financiële gegevens blijven afgeschermd en vragen extra verificatie in Beveiliging & privacy.</p>
            </fieldset>
          )}
          {aiProviderMessage && <p role="status" className="text-[11px] text-[var(--text-secondary)]">{aiProviderMessage}</p>}
        </div>
      )}

      {/* Tab 1: Transparent Memory Engine */}
      {activeTab === 'memory' && (
        <MemoryManagerView
          memories={memories}
          onAddMemory={onAddMemory}
          onDeleteMemory={onDeleteMemory}
          onUpdateMemories={onUpdateMemories}
          isNl={isNl}
        />
      )}

      {/* Tab 2: Smart Notifications & Quiet Hours */}
      {activeTab === 'notifications' && notificationSettings && onUpdateNotificationSettings && (
        <div className="space-y-6">
          {/* Main Notification Controls */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-2)] p-6 shadow-xs space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--surface-2)]">
              <div>
                <h3 className="font-serif text-lg font-medium text-[var(--text-primary)]">
                  Meldingen met mate
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-1 font-light">
                  Kies wanneer Alchemy je mag storen. Belangrijke herinneringen blijven gericht; onnodige meldingen vermijden we.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateNotificationSettings({
                      ...notificationSettings,
                      enabled: !notificationSettings.enabled,
                    })
                  }
                  className={`px-4 py-1.5 rounded-full text-xs font-medium transition cursor-pointer ${
                    notificationSettings.enabled
                      ? 'bg-[var(--surface-raised)] text-[var(--text-primary)] border border-[var(--border-strong)]'
                      : 'bg-[var(--surface-2)] text-[var(--text-secondary)]'
                  }`}
                >
                  {notificationSettings.enabled ? 'Meldingen ingeschakeld' : 'Meldingen gepauzeerd'}
                </button>
              </div>
            </div>

            {/* Quiet Hours Configuration */}
            <div className="p-4 rounded-xl bg-[var(--surface-1)] border border-[var(--surface-raised)] space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-[var(--accent-secondary)]">
                  <Clock className="w-4 h-4" />
                  <span className="text-xs font-semibold uppercase tracking-wider">
                    Stille uren (niet storen)
                  </span>
                </div>
                <span className="text-[11px] text-[var(--text-secondary)]">Geen niet-dringende meldingen</span>
              </div>

              <p className="text-xs text-[var(--text-secondary)] font-light">
                Tijdens deze uren worden niet-dringende herinneringen en suggesties stilgehouden.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div>
                  <label className="text-xs font-medium text-[var(--text-primary)] block mb-1">
                    Stille uren beginnen
                  </label>
                  <input
                    type="time"
                    value={notificationSettings.quietHoursStart}
                    onChange={(e) =>
                      onUpdateNotificationSettings({
                        ...notificationSettings,
                        quietHoursStart: e.target.value,
                      })
                    }
                    className="w-full bg-[var(--surface-2)] border border-[var(--border-subtle)] rounded-lg p-2 text-xs text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-[var(--text-primary)] block mb-1">
                    Stille uren eindigen
                  </label>
                  <input
                    type="time"
                    value={notificationSettings.quietHoursEnd}
                    onChange={(e) =>
                      onUpdateNotificationSettings({
                        ...notificationSettings,
                        quietHoursEnd: e.target.value,
                      })
                    }
                    className="w-full bg-[var(--surface-2)] border border-[var(--border-subtle)] rounded-lg p-2 text-xs text-[var(--text-primary)]"
                  />
                </div>
              </div>
            </div>

            {/* Frequency & Channels */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl border border-[var(--surface-raised)] bg-[var(--surface-1)] space-y-3">
                <span className="text-xs font-semibold text-[var(--text-primary)] block">
                  Waar ontvang je meldingen?
                </span>

                <div className="space-y-2.5">
                  <label className="flex items-center justify-between cursor-pointer">
                    <span className="text-xs text-[var(--text-secondary)]">In Alchemy</span>
                    <input
                      type="checkbox"
                      checked={notificationSettings.inAppNotificationsEnabled}
                      onChange={(e) =>
                        onUpdateNotificationSettings({
                          ...notificationSettings,
                          inAppNotificationsEnabled: e.target.checked,
                        })
                      }
                      className="accent-[var(--accent-secondary)] w-4 h-4"
                    />
                  </label>

                  <label className="flex items-center justify-between cursor-pointer">
                    <div>
                      <span className="text-xs text-[var(--text-secondary)] block">Pushmeldingen op dit toestel</span>
                      <span className="text-[10px] text-[var(--text-muted)]">
                        Toestemming: {pushStatus}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {pushStatus !== 'granted' && (
                        <button
                          type="button"
                          onClick={handleRequestPush}
                          className="text-[10px] font-medium text-[var(--accent-secondary)] underline cursor-pointer"
                        >
                          Aanzetten
                        </button>
                      )}
                      <input
                        type="checkbox"
                        checked={notificationSettings.browserPushEnabled && pushStatus === 'granted'}
                        disabled={pushStatus !== 'granted'}
                        onChange={(e) =>
                          onUpdateNotificationSettings({
                            ...notificationSettings,
                            browserPushEnabled: e.target.checked,
                          })
                        }
                        className="accent-[var(--accent-secondary)] w-4 h-4"
                      />
                    </div>
                  </label>

                  <label className="flex items-center justify-between cursor-pointer">
                    <span className="text-xs text-[var(--text-secondary)]">Geluid bij meldingen</span>
                    <input
                      type="checkbox"
                      checked={notificationSettings.soundEnabled}
                      onChange={(e) =>
                        onUpdateNotificationSettings({
                          ...notificationSettings,
                          soundEnabled: e.target.checked,
                        })
                      }
                      className="accent-[var(--accent-secondary)] w-4 h-4"
                    />
                  </label>
                </div>
              </div>

              {/* Maximum Daily Rate */}
              <div className="p-4 rounded-xl border border-[var(--surface-raised)] bg-[var(--surface-1)] space-y-3">
                <span className="text-xs font-semibold text-[var(--text-primary)] block">
                  Maximaal aantal meldingen
                </span>
                <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                  Beperk het aantal proactieve meldingen per dag.
                </p>

                <div>
                  <div className="flex items-center justify-between mb-1 text-xs">
                    <span className="text-[var(--text-secondary)]">Maximum per dag:</span>
                    <strong className="text-[var(--text-primary)]">{notificationSettings.maxDailyFrequency} per dag</strong>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={5}
                    value={notificationSettings.maxDailyFrequency}
                    onChange={(e) =>
                      onUpdateNotificationSettings({
                        ...notificationSettings,
                        maxDailyFrequency: parseInt(e.target.value, 10),
                      })
                    }
                    className="w-full accent-[var(--accent-secondary)]"
                  />
                  <div className="flex justify-between text-[10px] text-[var(--text-muted)] mt-1">
                    <span>1 (weinig)</span>
                    <span>3 (gemiddeld)</span>
                    <span>5 (meer)</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Notification Topics */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--text-muted)] block">
                  {isNl ? 'Welke meldingen wil je ontvangen?' : 'Which notifications should Alchemy send?'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    sendBrowserNotification(
                      'P & M Alchemy Sovereign OS',
                      isNl
                        ? 'Testmelding: Je notificaties zijn discreet en doelgericht ingesteld.'
                        : 'Test alert: Your notifications are calibrated with discretion and purpose.'
                    );
                  }}
                  className="text-xs text-[var(--accent-secondary)] hover:underline font-medium cursor-pointer"
                >
                  {isNl ? 'Testmelding versturen' : 'Send test notification'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {[
                  {
                    key: 'reminderNotifications',
                    label: isNl ? 'Herinneringsnotificaties (bv. zondagse lichaamsmetingen)' : 'Reminder notifications (e.g. Sunday measurement)',
                  },
                  {
                    key: 'calendarNotifications',
                    label: isNl ? 'Agenda-afspraken & tijdslots (Patricia\'s agenda)' : 'Calendar notifications (Patricia\'s schedule)',
                  },
                  {
                    key: 'mealPlanningNotifications',
                    label: isNl ? 'Maaltijdplanning herinneringen (donderdag 18:00)' : 'Meal planning alerts (Thursday 18:00 prompt)',
                  },
                  {
                    key: 'healthMovementReminders',
                    label: isNl ? 'Gezondheid & zachte bewegingsreminders (stappen)' : 'Health & movement reminders (steps/walks)',
                  },
                  {
                    key: 'marilunaNotifications',
                    label: isNl ? 'Mariluna zakelijke alerts (cliëntberichten & follow-ups)' : 'Mariluna business alerts (client inquiries)',
                  },
                  {
                    key: 'importantAiSuggestions',
                    label: isNl ? 'Belangrijke AI-suggesties (capaciteit & herplanning)' : 'Important AI suggestions (capacity & rescheduling)',
                  },
                  {
                    key: 'cycleInsights',
                    label: isNl ? 'Cyclus-inzichten & energievensters (Strikt privé)' : 'Cycle phase insights (Strictly private)',
                  },
                  {
                    key: 'forgottenIdeas',
                    label: isNl ? 'Herontdekken vergeten ideeën' : 'Rediscovering dormant ideas',
                  },
                ].map((item) => {
                  const isChecked = Boolean(notificationSettings[item.key as keyof NotificationSettings]);
                  return (
                    <label
                      key={item.key}
                      className="flex items-center justify-between p-3 rounded-xl bg-[var(--surface-1)] border border-[var(--border-subtle)] cursor-pointer hover:bg-[var(--surface-2)] transition"
                    >
                      <span className="text-xs text-[var(--text-primary)] pr-2">{item.label}</span>
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={(e) =>
                          onUpdateNotificationSettings({
                            ...notificationSettings,
                            [item.key]: e.target.checked,
                          })
                        }
                        className="accent-[var(--accent-secondary)] w-4 h-4 shrink-0"
                      />
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab: Integrations */}
      {activeTab === 'integrations' && integrations && onUpdateIntegrations && (
        <IntegrationsView
          integrations={integrations}
          onUpdateIntegrations={onUpdateIntegrations}
          onSyncCalendarEvents={onSyncCalendarEvents}
          lang={isNl ? 'nl' : 'en'}
          onNavigateToNotifications={() => setActiveTab('notifications')}
        />
      )}

      {/* Tab 3: Security & Privacy Center */}
      {activeTab === 'security' && (
        <SecurityPrivacyCenter
          memories={memories}
          onDeleteMemory={onDeleteMemory}
          onClearAllMemories={() => {
            memories.forEach((m) => onDeleteMemory(m.id));
          }}
          onExportCompleteData={onExportData}
          onResetCompleteData={onResetData}
        />
      )}

      {/* Tab 3: Data Management & Export */}
      {activeTab === 'data' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-2)] p-5 space-y-4">
            <div>
              <h3 className="font-serif text-lg font-medium text-[var(--text-primary)]">
                {isNl ? 'Waar staan je gegevens?' : 'Where your data is stored'}
              </h3>
              <p className="text-xs text-[var(--text-secondary)] mt-1">
                {isNl ? 'Controleer wanneer Alchemy je gegevens lokaal heeft bewaard en wanneer je laatste reservekopie werd gemaakt.' : 'Check when Alchemy last saved your data locally and when your latest backup was created.'}
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div id="cloud-sync-status" className="rounded-xl bg-[var(--surface-1)] border border-[var(--border-subtle)] p-4">
                <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]"><Upload className="w-4 h-4 text-[#8C7654]" />Versleutelde cloudkopie</div>
                <p className="mt-2 text-sm font-semibold text-[var(--text-primary)]">{CLOUD_STATUS_LABEL[cloudSync?.status || 'off'] || 'Onbekend'}</p>
                {cloudSync?.lastSyncedAt && <p className="text-[11px] text-[var(--text-secondary)]">Laatst gelijk: {new Date(cloudSync.lastSyncedAt).toLocaleString('nl-BE')}</p>}
                {cloudSync && ['synced', 'offline', 'error'].includes(cloudSync.status) && (
                  <button type="button" onClick={cloudSync.onSyncNow} className="mt-2 text-[11px] text-[var(--accent-secondary)] hover:underline">Nu gelijkzetten</button>
                )}
              </div>
              <div className="rounded-xl bg-[var(--surface-1)] border border-[var(--border-subtle)] p-4">
                <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]"><Database className="w-4 h-4 text-[#8C7654]" />{isNl ? 'Laatst lokaal opgeslagen' : 'Last saved locally'}</div>
                <p className="mt-2 text-sm font-semibold text-[var(--text-primary)]">{lastSavedAt ? new Date(lastSavedAt).toLocaleString(isNl ? 'nl-BE' : 'en-GB') : (isNl ? 'Nog geen wijziging sinds openen' : 'No changes since opening')}</p>
              </div>
              <div className="rounded-xl bg-[var(--surface-1)] border border-[var(--border-subtle)] p-4">
                <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]"><Download className="w-4 h-4 text-[#8C7654]" />{isNl ? 'Laatste reservekopie' : 'Last backup'}</div>
                <p className="mt-2 text-sm font-semibold text-[var(--text-primary)]">{lastBackupAt ? new Date(lastBackupAt).toLocaleString(isNl ? 'nl-BE' : 'en-GB') : (isNl ? 'Nog geen reservekopie geregistreerd' : 'No backup recorded yet')}</p>
              </div>
            </div>
            <div className="flex items-start gap-2 text-[11px] text-[var(--text-secondary)]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#A17B43]" />
              <p>{cloudSync?.status === 'synced' || cloudSync?.status === 'saving' ? 'Je gegevens staan op dit toestel én versleuteld in de cloud. Andere toestellen waarop je inlogt, krijgen dezelfde gegevens. Een extra reservekopie blijft verstandig.' : 'Zolang de cloudkopie niet actief is, staan je gegevens alleen in deze browser. Bewaar daarom ook een reservekopie buiten dit toestel.'}</p>
            </div>
          </div>
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-2)] p-6 shadow-xs space-y-6">
            <div>
              <h3 className="font-serif text-lg font-medium text-[var(--text-primary)]">
                Gegevensopslag & Reservekopieën
              </h3>
              <p className="text-xs text-[var(--text-secondary)] mt-1 font-light">
                Je gegevens worden op dit toestel bewaard en, als de cloudkopie actief is, versleuteld gelijkgezet met je andere toestellen. Een reservekopie exporteren kan altijd.
              </p>
            </div>

            {/* Sample Data Toggle */}
            <div className="flex items-center justify-between p-4 rounded-xl bg-[var(--surface-1)] border border-[var(--border-subtle)]">
              <div>
                <span className="text-xs font-semibold text-[var(--text-primary)] block">
                  Voorbeeldgegevens
                </span>
                <span className="text-[11px] text-[var(--text-secondary)]">
                  {isSampleData
                    ? 'Voorbeeldtaken, doelen, ideeën en agenda-items worden getoond.'
                    : 'Voorbeeldgegevens zijn uitgeschakeld. Je eigen gegevens worden getoond.'}
                </span>
              </div>
              <button
                onClick={onToggleSampleData}
                className="px-3.5 py-1.5 rounded-lg border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-raised)] transition cursor-pointer"
              >
                {isSampleData ? 'Verwijder voorbeeldgegevens' : 'Laad voorbeeldgegevens'}
              </button>
            </div>

            {/* Export / Import */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <button
                onClick={onExportData}
                className="flex items-center justify-center gap-2 p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-2)] hover:bg-[var(--surface-1)] transition text-xs font-medium text-[var(--text-primary)] cursor-pointer shadow-xs"
              >
                <Download className="w-4 h-4 text-[#8C7654]" />
                <span>Exporteer reservekopie (JSON)</span>
              </button>

              <label className="flex items-center justify-center gap-2 p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-2)] hover:bg-[var(--surface-1)] transition text-xs font-medium text-[var(--text-primary)] cursor-pointer shadow-xs">
                <Upload className="w-4 h-4 text-[#8C7654]" />
                <span>Controleer & herstel reservekopie (JSON)</span>
                <input
                  type="file"
                  accept=".json"
                  onChange={onImportData}
                  className="hidden"
                />
              </label>
            </div>

            {/* Danger Zone: Reset */}
            <div className="pt-4 border-t border-[var(--border-subtle)] flex items-center justify-between">
              <div>
                <span className="text-xs font-medium text-[var(--status-danger)] block">
                  Omgeving resetten
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">
                  Wist lokaal opgeslagen gegevens en herstelt de standaardinstellingen.
                </span>
              </div>
              <button
                type="button"
                onClick={onResetData}
                className="px-4 py-1.5 rounded-lg border border-[#6B3B37] bg-[#332321] text-xs font-medium text-[var(--status-danger)] hover:bg-[var(--surface-raised)] transition cursor-pointer"
              >
                Herstellen naar standaard
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
