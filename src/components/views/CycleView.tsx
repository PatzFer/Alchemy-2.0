import React, { useState } from 'react';
import {
  Sparkles,
  Calendar,
  Lock,
  Plus,
  Edit3,
  CheckCircle2,
  Info,
  ShieldCheck,
  ChevronRight,
  Sliders,
  RotateCcw,
  Activity,
  Heart,
  Moon,
  Compass,
} from 'lucide-react';
import {
  CycleProfile,
  CyclePhase,
  DailyCheckIn,
  EnergyLevel,
  MoodState,
  AppetiteLevel,
  PhysicalComfort,
  CycleEntry,
  CycleBleedingType,
  BleedingIntensity,
  CycleSymptom,
} from '../../types';
import { BLEEDING_LABELS, SYMPTOM_LABELS, daysSinceLastBleeding, findRecurringSymptoms, findSymptomPatterns, getCycleCertainty, upsertSymptomLog } from '../../lib/cycleInsights';
import {
  calculateCycleStatus,
  hasValidCycleAnchor,
  getWeeklyCycleInsight,
  PHASE_DETAILS,
  synthesizeEnergyAndCycleGuidance,
} from '../../lib/cycleUtils';
import { getMoonPhase } from '../../lib/moonPhase';

interface CycleViewProps {
  cycleProfile: CycleProfile;
  onUpdateCycleProfile: (profile: CycleProfile) => void;
  dailyCheckIns: DailyCheckIn[];
  onSaveDailyCheckIn: (checkIn: DailyCheckIn) => void;
  onOpenAssistantWithPrompt?: (prompt: string) => void;
}

export const CycleView: React.FC<CycleViewProps> = ({
  cycleProfile,
  onUpdateCycleProfile,
  dailyCheckIns,
  onSaveDailyCheckIn,
  onOpenAssistantWithPrompt,
}) => {
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const moon = getMoonPhase(new Date());
  const hasCycleAnchor = cycleProfile.trackingEnabled && hasValidCycleAnchor(cycleProfile, todayStr);
  // Keep calculations finite before the owner has logged a first period date.
  const cycleStatus = calculateCycleStatus({
    ...cycleProfile,
    lastPeriodStartDate: hasCycleAnchor ? cycleProfile.lastPeriodStartDate : todayStr,
    overridePhase: hasCycleAnchor ? cycleProfile.overridePhase : undefined,
  }, todayStr);
  const weeklyInsight = getWeeklyCycleInsight(cycleStatus);
  const activePhaseDetails = PHASE_DETAILS[cycleStatus.activePhase];

  const todayCheckIn = dailyCheckIns.find((c) => c.date === todayStr);
  const energyGuidance = synthesizeEnergyAndCycleGuidance(cycleStatus, todayCheckIn);

  // Modal / Accordion States
  const [isEditingSettings, setIsEditingSettings] = useState(false);
  const [showLogPeriodModal, setShowLogPeriodModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);

  // Settings form state
  const [cycleLengthInput, setCycleLengthInput] = useState(cycleProfile.averageCycleLength);
  const [periodLengthInput, setPeriodLengthInput] = useState(cycleProfile.averagePeriodLength);
  const [lastStartInput, setLastStartInput] = useState(cycleProfile.lastPeriodStartDate);
  const [bleedingTypeInput, setBleedingTypeInput] = useState<CycleBleedingType>(cycleProfile.bleedingType === 'natural' ? 'natural' : 'irregular');
  const certainty = getCycleCertainty(cycleProfile);
  const noPhases = certainty.level === 'no_phases';
  const symptomLogs = cycleProfile.symptomLogs || [];
  const patterns = findSymptomPatterns(cycleProfile);
  const recurring = findRecurringSymptoms(cycleProfile, todayStr);
  const daysSince = daysSinceLastBleeding(cycleProfile, todayStr);
  const [logDate, setLogDate] = useState(todayStr);
  const logForDate = symptomLogs.find((l) => l.date === logDate);
  const [logBleeding, setLogBleeding] = useState<BleedingIntensity | undefined>(logForDate?.bleeding);
  const [logSymptoms, setLogSymptoms] = useState<CycleSymptom[]>(logForDate?.symptoms || []);
  const [logNote, setLogNote] = useState(logForDate?.note || '');
  const [logSaved, setLogSaved] = useState(false);
  const loadLogDate = (date: string) => {
    const existing = symptomLogs.find((l) => l.date === date);
    setLogDate(date);
    setLogBleeding(existing?.bleeding);
    setLogSymptoms(existing?.symptoms || []);
    setLogNote(existing?.note || '');
  };
  const saveSymptomLog = () => {
    if (!logDate || logDate > todayStr) return;
    onUpdateCycleProfile({
      ...cycleProfile,
      symptomLogs: upsertSymptomLog(symptomLogs, { id: logForDate?.id || `csl-${logDate}`, date: logDate, bleeding: logBleeding, symptoms: logSymptoms, note: logNote.trim() || undefined }),
      lastUpdated: todayStr,
    });
    setLogSaved(true);
    setTimeout(() => setLogSaved(false), 2500);
  };
  const deleteSymptomLog = (date: string) => {
    if (!window.confirm('Deze notitie definitief wissen?')) return;
    onUpdateCycleProfile({ ...cycleProfile, symptomLogs: symptomLogs.filter((l) => l.date !== date), lastUpdated: todayStr });
    if (date === logDate) { setLogBleeding(undefined); setLogSymptoms([]); setLogNote(''); }
  };
  const [overridePhaseInput, setOverridePhaseInput] = useState<CyclePhase | 'auto'>(
    cycleProfile.overridePhase || 'auto'
  );

  // New period log form state
  const [newLogStartDate, setNewLogStartDate] = useState(todayStr);
  const [newLogEndDate, setNewLogEndDate] = useState('');
  const [newLogNotes, setNewLogNotes] = useState('');
  const [periodLogError, setPeriodLogError] = useState<string | null>(null);

  // Daily energy check-in state
  const [energyLevel, setEnergyLevel] = useState<EnergyLevel>(todayCheckIn?.energy || 'normal');
  const [mood, setMood] = useState<MoodState | undefined>(todayCheckIn?.mood);
  const [hunger, setHunger] = useState<AppetiteLevel | undefined>(todayCheckIn?.hunger);
  const [comfort, setComfort] = useState<PhysicalComfort | undefined>(todayCheckIn?.physicalDiscomfort);
  const [checkInNotes, setCheckInNotes] = useState(todayCheckIn?.notes || '');
  const [checkInSavedNotice, setCheckInSavedNotice] = useState(false);

  const handleSaveCheckIn = () => {
    const updated: DailyCheckIn = {
      id: todayCheckIn?.id || `dci-${todayStr}`,
      date: todayStr,
      energy: energyLevel,
      mood,
      hunger,
      physicalDiscomfort: comfort,
      notes: checkInNotes,
      timestamp: new Date().toISOString(),
    };
    onSaveDailyCheckIn(updated);
    setCheckInSavedNotice(true);
    setTimeout(() => setCheckInSavedNotice(false), 2500);
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isInteger(cycleLengthInput) || cycleLengthInput < 21 || cycleLengthInput > 45) return;
    if (!Number.isInteger(periodLengthInput) || periodLengthInput < 2 || periodLengthInput > 10) return;
    if (!lastStartInput || lastStartInput > todayStr) return;
    const updated: CycleProfile = {
      ...cycleProfile,
      averageCycleLength: Number(cycleLengthInput),
      averagePeriodLength: Number(periodLengthInput),
      lastPeriodStartDate: lastStartInput,
      trackingEnabled: Boolean(lastStartInput),
      overridePhase: overridePhaseInput === 'auto' ? undefined : overridePhaseInput,
      bleedingType: bleedingTypeInput,
      lastUpdated: todayStr,
    };
    onUpdateCycleProfile(updated);
    setIsEditingSettings(false);
  };

  const handleLogNewPeriod = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLogStartDate || newLogStartDate > todayStr) {
      setPeriodLogError('Kies een geldige startdatum die vandaag of eerder valt.');
      return;
    }
    if (newLogEndDate && (newLogEndDate < newLogStartDate || newLogEndDate > todayStr)) {
      setPeriodLogError('De einddatum moet op of na de startdatum liggen en mag niet in de toekomst vallen.');
      return;
    }
    if (cycleProfile.history.some((entry) => entry.startDate === newLogStartDate)) {
      setPeriodLogError('Deze startdatum staat al in je cyclusgeschiedenis.');
      return;
    }
    setPeriodLogError(null);
    const newEntry: CycleEntry = {
      id: `ce-${Date.now()}`,
      startDate: newLogStartDate,
      endDate: newLogEndDate || undefined,
      notes: newLogNotes,
      confirmedByUser: true,
    };

    const updatedHistory = [...cycleProfile.history, newEntry].sort((a, b) => b.startDate.localeCompare(a.startDate));
    const latestKnownStart = [cycleProfile.lastPeriodStartDate, ...updatedHistory.map((entry) => entry.startDate)]
      .filter((date) => Boolean(date) && date <= todayStr)
      .sort((a, b) => b.localeCompare(a))[0] || newLogStartDate;
    const updated: CycleProfile = {
      ...cycleProfile,
      lastPeriodStartDate: latestKnownStart,
      trackingEnabled: true,
      history: updatedHistory,
      overridePhase: undefined, // Clear override upon logging actual date
      lastUpdated: todayStr,
    };

    onUpdateCycleProfile(updated);
    setShowLogPeriodModal(false);
    setNewLogNotes('');
    setNewLogEndDate('');
    setPeriodLogError(null);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-8 pb-16">
      {/* Editorial Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-6">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="text-[11px] uppercase tracking-widest text-[var(--accent-secondary)] font-medium">
              Privé
            </span>
            <span className="text-[#C5BAA8]">•</span>
            <div className="flex items-center gap-1 text-[11px] text-[var(--text-secondary)] bg-[var(--surface-2)] px-2 py-0.5 rounded-full">
              <Lock className="w-3 h-3 text-[var(--accent-secondary)]" />
              <span>Alleen zichtbaar in Privé</span>
            </div>
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-normal tracking-tight text-[var(--text-primary)]">
            Mijn cyclus
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)] max-w-xl font-light">
            Een rustig ritme om je energie en planning af te stemmen op je natuurlijke eb en vloed, zonder strakke regels.
          </p>
        </div>

        {/* Action buttons: Settings & Log Period */}
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => { setPeriodLogError(null); setShowLogPeriodModal(true); }}
            id="log-period-btn"
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#74334D] text-[#FFF4F0] text-xs font-medium hover:bg-[#87405B] transition shadow-xs cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[#C5A880]" />
            <span>Menstruatie noteren</span>
          </button>
          <button
            onClick={() => setIsEditingSettings(!isEditingSettings)}
            id="cycle-settings-btn"
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-2)] text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] transition cursor-pointer"
          >
            <Sliders className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
            <span>Instellingen</span>
          </button>
        </div>
      </div>

      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="w-12 h-12 rounded-full bg-[var(--surface-2)] flex items-center justify-center text-2xl" aria-hidden="true">
          {moon.emoji}
        </div>
        <div className="flex-1">
          <div className="text-[10px] uppercase tracking-widest text-[var(--accent-secondary)] font-semibold">Natuurlijk ritme · Maanfase</div>
          <h3 className="font-serif text-lg text-[var(--text-primary)]">{moon.name}</h3>
          <p className="text-xs text-[var(--text-secondary)]">{moon.illumination}% verlicht · {moon.theme} Een astronomische indicatie als reflectie- en natuurkader, geen medische of bewezen cyclusvoorspelling.</p>
        </div>
        <button
          type="button"
          onClick={() => onOpenAssistantWithPrompt?.(`Help me op een nuchtere, reflectieve manier mijn huidige cyclusfase (${activePhaseDetails.title}) en de huidige maanstand (${moon.name}) naast elkaar te bekijken. Maak duidelijk onderscheid tussen fysiologische kennis en symbolische reflectie. Geef me enkele haalbare suggesties voor vandaag.`)}
          className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] hover:bg-[var(--surface-2)]"
        >Reflecteer met Jarvis</button>
      </section>

      {/* Edit Profile / Override Accordion */}
      {isEditingSettings && (
        <form
          onSubmit={handleSaveSettings}
          className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 shadow-sm space-y-4 animate-in fade-in duration-200"
        >
          <div className="flex items-center justify-between pb-3 border-b border-[#EBE4D5]">
            <h3 className="font-serif text-base font-medium text-[var(--text-primary)]">
              Cyclusinstellingen
            </h3>
            <span className="text-[11px] text-[#7E756C]">Deze waarden verfijnen de inschatting</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Startdatum laatste menstruatie
              </label>
              <input
                type="date"
                value={lastStartInput}
                onChange={(e) => setLastStartInput(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-2)] text-xs text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-secondary)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Gemiddelde cycluslengte (dagen)
              </label>
              <input
                type="number"
                min="21"
                max="45"
                value={cycleLengthInput}
                onChange={(e) => setCycleLengthInput(Number(e.target.value))}
                required
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-2)] text-xs text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-secondary)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Gemiddelde duur menstruatie (dagen)
              </label>
              <input
                type="number"
                min="2"
                max="10"
                value={periodLengthInput}
                onChange={(e) => setPeriodLengthInput(Number(e.target.value))}
                required
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-2)] text-xs text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-secondary)]"
              />
            </div>
            <div>
              <label htmlFor="cycle-bleeding-type" className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Soort bloeding
              </label>
              <select
                id="cycle-bleeding-type"
                value={bleedingTypeInput}
                onChange={(e) => setBleedingTypeInput(e.target.value as CycleBleedingType)}
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-2)] text-xs text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-secondary)]"
              >
                <option value="irregular">Licht, onregelmatig of weg (bv. hormoonspiraal)</option>
                <option value="natural">Natuurlijk en vrij regelmatig</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Fase handmatig kiezen
              </label>
              <select
                value={overridePhaseInput}
                onChange={(e) => setOverridePhaseInput(e.target.value as CyclePhase | 'auto')}
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-2)] text-xs text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-secondary)]"
              >
                <option value="auto">Automatische inschatting ({cycleStatus.estimatedPhase})</option>
                <option value="menstrual">Menstruatie</option>
                <option value="follicular">Folliculair</option>
                <option value="ovulatory">Ovulatie</option>
                <option value="luteal">Luteaal</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setIsEditingSettings(false)}
              className="px-3.5 py-1.5 rounded-lg text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-2)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-[#74334D] text-[#FFF4F0] text-xs font-medium hover:bg-[#87405B] transition"
            >
              Opslaan
            </button>
          </div>
        </form>
      )}

      {hasCycleAnchor ? <>
      {/* Main Cycle Status Dashboard Hero */}
      <div className="rounded-3xl border border-[var(--border-subtle)] bg-radial from-[var(--surface-1)] to-[var(--surface-2)] p-6 sm:p-8 shadow-xs relative overflow-hidden">
        {/* Subtle decorative motif */}
        <div className="absolute top-0 right-0 w-80 h-80 rounded-full bg-[#E8DEC8]/25 blur-3xl -mr-20 -mt-20 pointer-events-none"></div>

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left Column: Phase & Day Counter */}
          <div className="lg:col-span-7 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 rounded-full text-[11px] font-medium tracking-wide uppercase bg-[var(--surface-2)]/80 border border-[var(--border-subtle)] text-[var(--text-secondary)] shadow-2xs">
                {noPhases ? (daysSince ? `Dag ${daysSince} sinds je laatste bloeding` : 'Geen vaste cyclus') : `Dag ${cycleStatus.cycleDay} van ${cycleStatus.totalCycleLength}`}
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-medium tracking-wide ${
                  cycleStatus.isOverridden
                    ? 'bg-[#E3DCCE] text-[var(--text-primary)]'
                    : 'bg-[#EBF1E8] text-[#3E5C38]'
                }`}
              >
                {cycleStatus.isOverridden ? 'Handmatig gekozen' : cycleStatus.phaseConfidence === 'User-Confirmed' ? 'Door jou bevestigd' : 'Geschat'}
              </span>
            </div>

            <div>
              <h2 className="font-serif text-3xl sm:text-4xl text-[var(--text-primary)] font-normal tracking-tight">
                {noPhases ? 'Geen vaste fases, en dat is oké' : activePhaseDetails.title}
              </h2>
              {!noPhases && <p className="mt-1 text-xs sm:text-sm text-[var(--text-secondary)] font-light">
                {activePhaseDetails.subheading}
              </p>}
            </div>

            {!noPhases && <p className="text-sm text-[var(--text-primary)] leading-relaxed max-w-lg font-normal">
              {activePhaseDetails.generalExperiences[0]}
            </p>}

            <p id="cycle-certainty" className="flex items-start gap-2 rounded-xl bg-[var(--surface-2)]/70 px-3 py-2 text-xs text-[var(--text-secondary)] max-w-lg">
              <Info className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[var(--accent-secondary)]" />
              <span>{certainty.message}</span>
            </p>

            {/* Cycle Progress Bar */}
            {!noPhases && <><div className="space-y-1.5 pt-2">
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span>Voortgang cyclus</span>
                <span className="font-mono text-[11px] text-[var(--text-primary)]">{cycleStatus.cycleProgressPercent}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-[#E5DDCF] overflow-hidden p-0.5">
                <div
                  className="h-full rounded-full bg-[var(--accent-secondary)] transition-all duration-500"
                  style={{ width: `${cycleStatus.cycleProgressPercent}%` }}
                ></div>
              </div>
            </div>

            {/* Next phase & next period metrics */}
            <div className="pt-2 grid grid-cols-2 gap-4 border-t border-[#E5DDCF]/80">
              <div>
                <span className="block text-[11px] text-[var(--text-muted)] uppercase tracking-wider">Volgende fase</span>
                <span className="text-xs font-medium text-[var(--text-primary)]">
                  {PHASE_DETAILS[cycleStatus.nextPhase.phase].title} over ~{cycleStatus.nextPhase.daysUntil} {cycleStatus.nextPhase.daysUntil > 1 ? 'dagen' : 'dag'}
                </span>
              </div>
              <div>
                <span className="block text-[11px] text-[var(--text-muted)] uppercase tracking-wider">Volgende menstruatie</span>
                <span className="text-xs font-medium text-[var(--text-primary)]">
                  {certainty.level === 'uncertain' ? 'Ruwe gok: ' : 'Rond '}{cycleStatus.nextPeriodDate} (~{cycleStatus.daysUntilNextPeriod} dagen)
                </span>
              </div>
            </div></>}
          </div>

          {/* Right Column: 4 Phases Map */}
          {!noPhases && <div className="lg:col-span-5 bg-[var(--surface-2)]/70 rounded-2xl border border-[var(--border-subtle)] p-5 shadow-xs space-y-3">
            <span className="text-[11px] uppercase tracking-wider text-[var(--accent-secondary)] font-medium block">
              De vier fasen
            </span>

            <div className="space-y-2">
              {(['menstrual', 'follicular', 'ovulatory', 'luteal'] as CyclePhase[]).filter((phaseKey) => certainty.showOvulation || phaseKey !== 'ovulatory').map((phaseKey) => {
                const isCurrent = cycleStatus.activePhase === phaseKey;
                const details = PHASE_DETAILS[phaseKey];
                return (
                  <div
                    key={phaseKey}
                    className={`p-3 rounded-xl transition border text-xs flex items-center justify-between ${
                      isCurrent
                        ? 'bg-[var(--surface-2)] border-[#BFA785] text-[var(--text-primary)] shadow-xs'
                        : 'bg-[var(--surface-1)]/60 border-transparent text-[var(--text-secondary)]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-1.5">
                        {isCurrent && <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-secondary)]"></span>}
                        <span className={`font-medium ${isCurrent ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'}`}>
                          {details.title}
                        </span>
                      </div>
                      <span className="text-[11px] text-[var(--text-muted)] block mt-0.5">{details.contextualTone}</span>
                    </div>
                    {isCurrent ? (
                      <span className="text-[10px] font-medium text-[var(--accent-secondary)] bg-[var(--surface-2)] px-2 py-0.5 rounded-full border border-[var(--border-subtle)]">
                        Nu
                      </span>
                    ) : (
                      <span className="text-[10px] text-[#A69C8E]">Later</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>}
        </div>
      </div>

      </> : (
        <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-6 sm:p-8 space-y-3">
          <div className="text-[10px] uppercase tracking-widest text-[var(--accent-secondary)] font-semibold">Cyclusregistratie</div>
          <h2 className="font-serif text-2xl text-[var(--text-primary)]">Begin met jouw eigen cyclusgegevens</h2>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed max-w-xl">Log een menstruatiestartdatum om een persoonlijke cyclusinschatting te zien. Zonder die datum tonen we geen fase of volgende menstruatie alsof we die kennen.</p>
          <button type="button" onClick={() => { setPeriodLogError(null); setShowLogPeriodModal(true); }} className="px-4 py-2 rounded-xl bg-[#74334D] text-[#FFF4F0] text-xs font-medium">Eerste menstruatiedatum toevoegen</button>
        </div>
      )}

      {/* Daily User-Reported Energy Check-in */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-[var(--accent-secondary)]" />
              <h3 className="font-serif text-lg font-medium text-[var(--text-primary)]">
                Energie vandaag
              </h3>
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Hoe jij je echt voelt gaat altijd voor op de cyclusinschatting.
            </p>
          </div>
          {checkInSavedNotice && (
            <span className="text-xs text-[#3E5C38] flex items-center gap-1 bg-[#EBF1E8] px-2.5 py-1 rounded-full animate-in fade-in">
              <CheckCircle2 className="w-3.5 h-3.5" /> Opgeslagen
            </span>
          )}
        </div>

        <div className="space-y-4">
          {/* Energy Rating Scale */}
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-2">
              Hoe is je energie vandaag?
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {[
                { val: 'very_low', label: 'Heel laag', desc: 'Rust nemen' },
                { val: 'low', label: 'Laag', desc: 'Rustig aan' },
                { val: 'normal', label: 'Normaal', desc: 'Gewoon tempo' },
                { val: 'good', label: 'Goed', desc: 'Goede focus' },
                { val: 'high', label: 'Hoog', desc: 'Veel energie' },
              ].map((item) => {
                const isSelected = energyLevel === item.val;
                return (
                  <button
                    key={item.val}
                    type="button"
                    onClick={() => setEnergyLevel(item.val as EnergyLevel)}
                    style={{
                      backgroundColor: isSelected ? '#563044' : 'var(--surface-2)',
                      color: isSelected ? '#F7EAF0' : 'var(--text-primary)',
                      borderColor: isSelected ? '#B8758E' : 'var(--border-subtle)',
                      boxShadow: isSelected ? '0 0 0 1px rgba(184,117,142,0.22)' : 'none',
                    }}
                    className="p-3 rounded-xl border text-left transition cursor-pointer hover:border-[var(--accent-rose)]"
                  >
                    <span className="block text-xs font-semibold">{item.label}</span>
                    <span style={{ color: isSelected ? '#E9CAD6' : 'var(--text-secondary)' }} className="block text-[10px] mt-0.5">
                      {item.desc}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional Mood & Physical Comfort Nuances */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
            <div>
              <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                Stemming (optioneel)
              </label>
              <select
                value={mood || ''}
                onChange={(e) => setMood((e.target.value as MoodState) || undefined)}
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-2)] text-xs text-[var(--text-primary)] focus:outline-none"
              >
                <option value="">Kies stemming...</option>
                <option value="calm">Rustig & gecentreerd</option>
                <option value="focused">Gefocust</option>
                <option value="reflective">Naar binnen gekeerd</option>
                <option value="sensitive">Gevoelig voor prikkels</option>
                <option value="expansive">Open & sociaal</option>
                <option value="overstimulated">Overprikkeld</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                Eetlust (optioneel)
              </label>
              <select
                value={hunger || ''}
                onChange={(e) => setHunger((e.target.value as AppetiteLevel) || undefined)}
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-2)] text-xs text-[var(--text-primary)] focus:outline-none"
              >
                <option value="">Normale eetlust...</option>
                <option value="low">Minder eetlust</option>
                <option value="normal">Normaal</option>
                <option value="increased">Meer trek / cravings</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                Lichaam (optioneel)
              </label>
              <select
                value={comfort || ''}
                onChange={(e) => setComfort((e.target.value as PhysicalComfort) || undefined)}
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-2)] text-xs text-[var(--text-primary)] focus:outline-none"
              >
                <option value="comfortable">Voelt goed</option>
                <option value="mild_cramps">Lichte krampen / pijn</option>
                <option value="fatigue">Lichamelijk moe</option>
                <option value="tension">Gespannen</option>
                <option value="restorative">Licht & hersteld</option>
              </select>
            </div>
          </div>

          {/* Quick reflection note */}
          <div>
            <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
              Notitie
            </label>
            <input
              type="text"
              placeholder="bv. 8 uur geslapen, helder in de ochtend, rustige avond nodig"
              value={checkInNotes}
              onChange={(e) => setCheckInNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-2)] text-xs text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-secondary)]"
            />
          </div>

          <div className="flex items-center justify-between pt-1">
            <div className="text-[11px] text-[var(--text-secondary)]">
              Samengevat: <strong className="font-medium text-[var(--text-primary)]">{hasCycleAnchor ? energyGuidance.headline : 'Je eigen energie-inschatting staat centraal. Voeg een menstruatiestartdatum toe voor cycluscontext.'}</strong>
            </div>
            <button
              type="button"
              onClick={handleSaveCheckIn}
              id="save-daily-checkin-btn"
              className="px-4 py-2 rounded-xl bg-[#74334D] text-[#FFF4F0] border border-[#C77A99] text-xs font-medium hover:bg-[#87405B] transition shadow-xs cursor-pointer"
            >
              Opslaan
            </button>
          </div>
        </div>
      </div>

      {hasCycleAnchor && <>
      {!noPhases && <>
      {/* Weekly Cycle Insight Section: "Your Week" */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-2)] p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4 text-[var(--accent-secondary)]" />
            <h3 className="font-serif text-lg font-medium text-[var(--text-primary)]">
              Jouw week
            </h3>
          </div>
          <span className="text-[11px] text-[var(--text-secondary)] bg-[#EDE6D7] px-2.5 py-0.5 rounded-full font-medium">
            {weeklyInsight.phaseLabel}
          </span>
        </div>

        <p className="text-xs text-[var(--text-secondary)] italic leading-relaxed">
          {weeklyInsight.headline}
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="p-4 rounded-xl bg-[var(--surface-2)] border border-[var(--border-subtle)] space-y-2">
            <span className="font-medium text-[var(--text-primary)] block text-xs">Wat je kunt merken</span>
            <p className="text-[var(--text-secondary)] leading-relaxed">{weeklyInsight.whatYouMightNotice}</p>
            <span className="font-medium text-[var(--text-primary)] block text-xs pt-2">Wat kan helpen</span>
            <p className="text-[var(--text-secondary)] leading-relaxed">{weeklyInsight.whatCouldBeUseful}</p>
          </div>

          <div className="p-4 rounded-xl bg-[var(--surface-2)] border border-[var(--border-subtle)] space-y-2">
            <span className="font-medium text-[var(--text-primary)] block text-xs">Prioriteiten</span>
            <p className="text-[var(--text-secondary)] leading-relaxed">{weeklyInsight.whatToPrioritize}</p>
            <span className="font-medium text-[var(--text-primary)] block text-xs pt-2">Niet te veel van</span>
            <p className="text-[var(--text-secondary)] leading-relaxed">{weeklyInsight.whatToAvoid}</p>
          </div>
        </div>

        {/* 1-2 Practical Suggestions */}
        <div className="p-3.5 rounded-xl bg-[#EDE7DB] border border-[var(--border-subtle)] space-y-1.5">
          <span className="text-[11px] uppercase tracking-wider font-semibold text-[#6C5E48] block">
            Praktische tips voor deze week
          </span>
          <ul className="space-y-1 text-xs text-[var(--text-primary)]">
            {weeklyInsight.practicalSuggestions.map((sug, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="text-[var(--accent-secondary)] font-bold">•</span>
                <span>{sug}</span>
              </li>
            ))}
          </ul>
        </div>

        {onOpenAssistantWithPrompt && (
          <div className="flex justify-end pt-1">
            <button
              onClick={() =>
                onOpenAssistantWithPrompt(
                  `Help me mijn week af te stemmen op mijn cyclusfase (${activePhaseDetails.title}) en mijn energie van vandaag.`
                )
              }
              className="flex items-center gap-1.5 text-xs text-[var(--accent-secondary)] hover:text-[var(--text-primary)] font-medium transition cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#C5A880]" />
              <span>Bespreek je week met Jarvis</span>
              <ChevronRight className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>

      </>}

      {!noPhases && <>
      {/* Cycle Education & Context */}
      <div className="rounded-2xl border border-[#E4DCCE] bg-[var(--surface-1)] p-6 shadow-xs space-y-4">
        <div className="flex items-center gap-2 pb-2 border-b border-[#EAE4D7]">
          <Info className="w-4 h-4 text-[var(--accent-secondary)]" />
          <h3 className="font-serif text-base font-medium text-[var(--text-primary)]">
            Over deze fase
          </h3>
        </div>

        <div className="space-y-3 text-xs text-[var(--text-secondary)]">
          <p className="leading-relaxed">
            In {activePhaseDetails.title} veranderen hormonen. Dit merken veel vrouwen, maar het hoeft niet:
          </p>
          <ul className="space-y-2">
            {activePhaseDetails.generalExperiences.map((exp, idx) => (
              <li key={idx} className="flex items-start gap-2 pl-1">
                <span className="text-[var(--accent-secondary)] mt-0.5">•</span>
                <span className="leading-relaxed">{exp}</span>
              </li>
            ))}
          </ul>

          <div className="mt-3 p-3 rounded-xl bg-[var(--surface-2)] border border-[#E0D7C7] text-[var(--text-secondary)]">
            <span className="font-semibold block text-[11px] uppercase tracking-wider text-[var(--accent-secondary)]">
              Voeding
            </span>
            <p className="mt-0.5 text-xs">{activePhaseDetails.nourishmentNuance}</p>
          </div>
        </div>
      </div>

      </>}

      </>}

      <section id="cycle-symptoms" className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="font-serif text-lg font-medium text-[var(--text-primary)]">Hoe voelt je lichaam?</h3>
            <p className="text-xs text-[var(--text-secondary)]">Tik aan wat klopt. Alleen in Privé; je kunt alles aanpassen of wissen.</p>
          </div>
          <label className="text-xs text-[var(--text-secondary)]">Datum 
            <input type="date" value={logDate} max={todayStr} onChange={(e) => e.target.value && loadLogDate(e.target.value)} className="ml-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2 py-1 text-xs text-[var(--text-primary)]" />
          </label>
        </div>
        <div>
          <div className="mb-2 text-[11px] uppercase tracking-wider text-[var(--text-muted)]">Bloeding</div>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(BLEEDING_LABELS) as BleedingIntensity[]).map((b) => <button key={b} type="button" aria-pressed={logBleeding === b} onClick={() => setLogBleeding(logBleeding === b ? undefined : b)} className={`rounded-full border px-3 py-1.5 text-xs transition ${logBleeding === b ? 'border-[var(--accent-secondary)] bg-[var(--surface-2)] font-medium text-[var(--text-primary)]' : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--surface-2)]'}`}>{BLEEDING_LABELS[b]}</button>)}
          </div>
        </div>
        <div>
          <div className="mb-2 text-[11px] uppercase tracking-wider text-[var(--text-muted)]">Klachten of signalen</div>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(SYMPTOM_LABELS) as CycleSymptom[]).map((sym) => {
              const active = logSymptoms.includes(sym);
              return <button key={sym} type="button" aria-pressed={active} onClick={() => setLogSymptoms(active ? logSymptoms.filter((x) => x !== sym) : [...logSymptoms, sym])} className={`rounded-full border px-3 py-1.5 text-xs transition ${active ? 'border-[var(--accent-secondary)] bg-[var(--surface-2)] font-medium text-[var(--text-primary)]' : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--surface-2)]'}`}>{SYMPTOM_LABELS[sym]}</button>;
            })}
          </div>
        </div>
        <textarea value={logNote} onChange={(e) => setLogNote(e.target.value)} rows={2} placeholder="Notitie (optioneel)" className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3 py-2 text-xs text-[var(--text-primary)]" />
        <div className="flex items-center justify-end gap-3">
          {logSaved && <span className="text-xs text-[var(--accent-secondary)]">Bewaard</span>}
          <button type="button" id="cycle-symptoms-save" onClick={saveSymptomLog} className="px-4 py-2 rounded-xl bg-[#74334D] text-[#FFF4F0] text-xs font-medium hover:bg-[#87405B]">Bewaar</button>
        </div>

        {symptomLogs.length > 0 && <div className="border-t border-[var(--border-subtle)] pt-3">
          <div className="mb-2 text-[11px] uppercase tracking-wider text-[var(--text-muted)]">Laatste notities</div>
          <ul className="space-y-1.5">
            {symptomLogs.slice(0, 7).map((l) => <li key={l.date} className="flex items-start justify-between gap-2 text-xs">
              <button type="button" onClick={() => loadLogDate(l.date)} className="min-w-0 flex-1 text-left text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
                <span className="font-mono text-[var(--text-primary)]">{l.date}</span>
                {l.bleeding && l.bleeding !== 'none' ? ` · bloeding: ${BLEEDING_LABELS[l.bleeding].toLowerCase()}` : ''}
                {l.symptoms.length ? ` · ${l.symptoms.map((x) => SYMPTOM_LABELS[x].toLowerCase()).join(', ')}` : ''}
              </button>
              <button type="button" onClick={() => deleteSymptomLog(l.date)} aria-label={`Wis notitie van ${l.date}`} className="shrink-0 rounded-full px-2 py-0.5 text-[11px] text-[var(--text-muted)] hover:bg-[var(--surface-2)]">Wis</button>
            </li>)}
          </ul>
        </div>}

        <div id="cycle-patterns" className="border-t border-[var(--border-subtle)] pt-3">
          <div className="mb-1 text-[11px] uppercase tracking-wider text-[var(--text-muted)]">Mogelijke patronen</div>
          {patterns.length || recurring.length
            ? <ul className="space-y-1 text-xs text-[var(--text-secondary)]">
                {patterns.slice(0, 5).map((p) => <li key={p.symptom + p.window}>• {p.text}</li>)}
                {recurring.slice(0, 3).map((r) => <li key={'r' + r.symptom}>• {r.text}</li>)}
              </ul>
            : <p className="text-xs text-[var(--text-muted)]">Nog niks dat opvalt. Blijf gewoon noteren wanneer je er zin in hebt; patronen komen vanzelf bovendrijven.</p>}
          <p className="mt-2 text-[11px] text-[var(--text-muted)]">Dit zijn observaties uit je eigen notities, geen diagnose. Twijfel je of heb je veel last, bespreek het met je huisarts of gynaecoloog.</p>
        </div>
      </section>

      {/* Cycle History & Privacy Safeguards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Cycle History card */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-serif text-sm font-medium text-[var(--text-primary)]">
              Eerdere cycli
            </h4>
            <button
              onClick={() => setShowLogPeriodModal(true)}
              className="text-xs text-[var(--accent-secondary)] hover:underline"
            >
              + Noteren
            </button>
          </div>

          <div className="space-y-2">
            {cycleProfile.history.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-3 text-center">Nog niets genoteerd.</p>
            ) : (
              cycleProfile.history.slice(0, 3).map((entry) => (
                <div
                  key={entry.id}
                  className="p-2.5 rounded-lg border border-[#E5DFD4] bg-[var(--surface-2)] text-xs flex items-center justify-between"
                >
                  <div>
                    <span className="font-medium text-[var(--text-primary)]">{entry.startDate}</span>
                    {entry.endDate && (
                      <span className="text-[var(--text-secondary)] text-[11px] ml-1">tot {entry.endDate}</span>
                    )}
                    {entry.notes && (
                      <p className="text-[11px] text-[var(--text-muted)] mt-0.5 truncate max-w-xs">{entry.notes}</p>
                    )}
                  </div>
                  <span className="text-[10px] text-[#4E6845] bg-[#EEF4ED] px-2 py-0.5 rounded-full font-medium">
                    {entry.confirmedByUser ? 'Bevestigd' : 'Geschat'}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Privacy & Medical Safeguards */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-2)] p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2 text-[var(--text-primary)]">
            <ShieldCheck className="w-4 h-4 text-[var(--accent-secondary)]" />
            <h4 className="font-serif text-sm font-medium">Privacy & veiligheid</h4>
          </div>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            <strong>Blijft in Privé:</strong> je cyclusdata en check-ins blijven alleen in Privé. Ze gaan nooit naar derden.
          </p>
          <label className="flex items-start gap-2.5 text-xs text-[var(--text-secondary)] leading-relaxed cursor-pointer">
            <input
              type="checkbox"
              id="cycle-share-mariluna"
              checked={cycleProfile.shareWithMariluna === true}
              onChange={(e) => {
                const enable = e.target.checked;
                if (enable && !window.confirm('Mariluna toont dan alleen je huidige cyclusfase als hulp bij plannen. Data, notities en check-ins blijven in Privé. Aanzetten?')) return;
                onUpdateCycleProfile({ ...cycleProfile, shareWithMariluna: enable, lastUpdated: new Date().toISOString() });
              }}
              className="mt-0.5 accent-[#74334D]"
            />
            <span>
              <strong>Fase tonen in Mariluna</strong> (standaard uit). Alleen de naam van je fase en een korte planningstip, nooit data of notities.
            </span>
          </label>
          <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed border-t border-[#E5DFD4] pt-2">
            <strong>Geen medisch advies:</strong> Alchemy geeft alleen achtergrondinformatie. Het stelt geen diagnoses en voorspelt geen vruchtbaarheid. Jouw eigen gevoel gaat altijd voor.
          </p>
        </div>
      </div>

      {/* Log Period Modal */}
      {showLogPeriodModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1816]/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-[var(--surface-1)] border border-[var(--border-subtle)] p-6 shadow-2xl space-y-4 text-[var(--text-primary)]">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)]">
              <h3 className="font-serif text-lg font-medium">Menstruatie noteren</h3>
              <button
                onClick={() => setShowLogPeriodModal(false)}
                className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Sluiten
              </button>
            </div>

            <form onSubmit={handleLogNewPeriod} className="space-y-4 text-xs">
              <div>
                <label className="block font-medium text-[var(--text-secondary)] mb-1">Startdatum</label>
                <input
                  type="date"
                  value={newLogStartDate}
                  onChange={(e) => { setNewLogStartDate(e.target.value); setPeriodLogError(null); }}
                  max={todayStr}
                  required
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-2)] text-xs text-[var(--text-primary)]"
                />
              </div>

              <div>
                <label className="block font-medium text-[var(--text-secondary)] mb-1">Einddatum (optioneel)</label>
                <input
                  type="date"
                  value={newLogEndDate}
                  onChange={(e) => { setNewLogEndDate(e.target.value); setPeriodLogError(null); }}
                  min={newLogStartDate}
                  max={todayStr}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-2)] text-xs text-[var(--text-primary)]"
                />
              </div>

              <div>
                <label className="block font-medium text-[var(--text-secondary)] mb-1">Notitie (optioneel)</label>
                <textarea
                  rows={2}
                  placeholder="bv. licht moe, warme thee hielp, goed geslapen"
                  value={newLogNotes}
                  onChange={(e) => setNewLogNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-2)] text-xs text-[var(--text-primary)]"
                />
              </div>

              {periodLogError && (
                <div role="alert" className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800">
                  {periodLogError}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowLogPeriodModal(false)}
                  className="px-3.5 py-1.5 rounded-lg text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-2)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#74334D] text-[#FFF4F0] font-medium hover:bg-[#87405B] transition"
                >
                  Opslaan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
