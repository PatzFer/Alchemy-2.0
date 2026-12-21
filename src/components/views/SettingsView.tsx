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
import { PhoneNotificationsSettings } from './PhoneNotificationsSettings';
import { SecurityPrivacyCenter } from './SecurityPrivacyCenter';
import { PasskeySetupCard } from '../PasskeySetupCard';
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
  const [aiProvider, setAiProvider] = useState<'local-rules' | 'gemini-server' | 'openai-server' | 'anthropic-server'>('local-rules');
  const [aiProviderReady, setAiProviderReady] = useState<{ gemini: boolean; openai: boolean; anthropic: boolean; reserve: boolean }>({ gemini: false, openai: false, anthropic: false, reserve: false });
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
        setAiProviderReady({ gemini: Boolean(data.aiProviderStatus?.geminiConfigured), openai: Boolean(data.aiProviderStatus?.openAiConfigured), anthropic: Boolean(data.aiProviderStatus?.anthropicConfigured), reserve: Boolean(data.aiProviderStatus?.reserveReady) });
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

  const handleAiProviderChange = async (provider: 'local-rules' | 'gemini-server' | 'openai-server' | 'anthropic-server') => {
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

        <div className="mt-5"><PasskeySetupCard /></div>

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
            <span>{isNl ? 'Meldingen' : 'Notifications'}</span>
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
            onChange={(event) => handleAiProviderChange(event.target.value as 'local-rules' | 'gemini-server' | 'openai-server' | 'anthropic-server')}
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-1)] px-3 py-2.5 text-xs text-[var(--text-primary)] disabled:opacity-60">
            <option value="local-rules">Lokale privacymodus (geen externe AI)</option>
            <option value="gemini-server">Google Gemini {aiProviderReady.gemini ? '— serverkey gevonden' : '— serverkey niet bevestigd'}</option>
            <option value="openai-server">ChatGPT (OpenAI) {aiProviderReady.openai ? '— serverkey en model gevonden' : '— serverkey/model niet bevestigd'}</option>
            <option value="anthropic-server">Claude (Anthropic) {aiProviderReady.anthropic ? '— serverkey gevonden' : '— serverkey niet bevestigd'}</option>
          </select>
          {aiProvider !== 'local-rules' && !(aiProvider === 'gemini-server' ? aiProviderReady.gemini : aiProvider === 'openai-server' ? aiProviderReady.openai : aiProviderReady.anthropic) && (
            <p id="jarvis-ai-provider-missing-key" className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-1)] px-3 py-2 text-[11px] text-[var(--text-primary)]">Let op: voor deze AI staat nog geen sleutel op de server. Jarvis kan dan niets vragen. Kies een andere, of laat de sleutel eerst instellen.</p>
          )}
          {aiProvider === 'gemini-server' && (
            <p id="jarvis-ai-reserve" className="text-[11px] text-[var(--text-secondary)]">{aiProviderReady.reserve
              ? 'Reserve staat klaar: doet Gemini het niet (druk, limiet, te traag), dan neemt Claude Haiku die ene vraag over. Kost een paar cent.'
              : 'Nog geen reserve: zodra er een Claude-sleutel op de server staat, springt Claude Haiku in als Gemini het niet doet.'}</p>
          )}
          {aiProvider === 'openai-server' && (
            <p className="text-[11px] text-[var(--text-secondary)]">ChatGPT kan nog niet naar foto's kijken (kledingcheck, kleurencheck, weegschaal). Daarvoor heb je Gemini of Claude nodig.</p>
          )}
          <p className="text-[11px] text-[var(--text-secondary)]">Gemini, ChatGPT en Claude worden alleen gebruikt wanneer de relevante domeintoestemming actief is. Externe AI kan promptinhoud en toegestane context ontvangen; controleer de voorwaarden en mogelijke kosten van de gekozen provider.</p>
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

      {/* Tab 2: Notifications (phone + quiet hours + kinds) */}
      {activeTab === 'notifications' && notificationSettings && onUpdateNotificationSettings && (
        <PhoneNotificationsSettings settings={notificationSettings} onChange={onUpdateNotificationSettings} />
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
