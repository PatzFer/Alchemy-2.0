import { estimateRhythm, signLabel } from '../lib/bodyRhythm';
import { piecesForAi, wardrobePieces } from '../lib/wardrobe';
import { tasteRulesFromProfile } from '../lib/foodTaste';
import { totalsForDay } from '../lib/nutritionTargets';
import { summarizeWeek } from '../lib/movementPlanner';
import { FACE_GUIDES, SHAPE_GUIDES, SILHOUETTES, latestMeasurementOf, resolveShape } from '../lib/styleGuide';
import React, { useState, useRef, useEffect } from 'react';
import { getIsoWeekKey, isOpenIdea } from '../lib/weekFocus';
import { WAT_NU_PROMPT } from '../lib/jarvisPrompts';
import {
  Sparkles,
  X,
  Send,
  ArrowRight,
  Compass,
  Calendar,
  Layers,
  ShieldCheck,
} from 'lucide-react';
import { AssistantMessage, Task, Goal, Idea, LifeProfile, MemoryItem, WellbeingState, Project, CalendarEvent, ContentPlan, MarilunaOffering, DailyCheckIn, DailyIntention, CycleProfile, FoundationFoodProfile, NutritionState, PersonalStyleState } from '../types';
import { sendChatMessage } from '../lib/aiService';
import { calculateCycleStatus, hasValidCycleAnchor } from '../lib/cycleUtils';
import { usesCyclePhases } from '../lib/cycleInsights';
import { getAstronomicalMoonPhase } from '../lib/celestialUtils';
import { parseChatText } from '../lib/chatText';

interface AIAssistantDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenSecuritySettings: () => void;
  messages: AssistantMessage[];
  onAddMessage: (msg: AssistantMessage) => void;
  tasks: Task[];
  goals: Goal[];
  ideas: Idea[];
  projects?: Project[];
  calendarEvents?: CalendarEvent[];
  contentPlan?: ContentPlan;
  offerings?: MarilunaOffering[];
  lifeProfile: LifeProfile;
  /** "Vandaag is een werkdag (vaste werkdagen: …)" */
  workLine?: string;
  memories: MemoryItem[];
  activeWorld: 'all' | 'personal' | 'mariluna';
  onExecuteAction: (action: any) => void;
  /** Bewaar een antwoord van Jarvis als bijlage bij een project. */
  onSaveToProject?: (projectId: string, text: string) => void;
  wellbeing?: WellbeingState;
  dailyCheckIns?: DailyCheckIn[];
  cycleProfile?: CycleProfile;
  /** Explicit permission for sensitive cycle details to be sent to the AI provider. Defaults to denied. */
  allowCycleDataToAI?: boolean;
  intentions?: DailyIntention[];
  activeContextItem?: any;
  foodProfile?: FoundationFoodProfile;
  personalStyle?: PersonalStyleState;
  nutrition?: NutritionState;
}

export const AIAssistantDrawer: React.FC<AIAssistantDrawerProps> = ({
  isOpen,
  onClose,
  onOpenSecuritySettings,
  messages,
  onAddMessage,
  tasks,
  goals,
  ideas,
  projects = [],
  calendarEvents = [],
  contentPlan,
  offerings = [],
  lifeProfile,
  workLine,
  memories,
  activeWorld,
  onExecuteAction,
  onSaveToProject,
  wellbeing,
  dailyCheckIns = [],
  cycleProfile,
  foodProfile,
  personalStyle,
  nutrition,
  allowCycleDataToAI = false,
  intentions = [],
  activeContextItem,
}) => {
  const [inputText, setInputText] = useState('');
  const [savingMsgId, setSavingMsgId] = useState<string | null>(null);
  const [savedMsgIds, setSavedMsgIds] = useState<string[]>([]);
  const [isThinking, setIsThinking] = useState(false);
  const [chosenWorld, setChosenWorld] = useState<'personal' | 'mariluna' | null>(activeWorld === 'all' ? null : activeWorld);
  const assistantWorld = activeWorld === 'all' ? chosenWorld || 'all' : activeWorld;

  useEffect(() => {
    setChosenWorld(activeWorld === 'all' ? null : activeWorld);
  }, [activeWorld]);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const lastProcessedMsgIdRef = useRef<string | null>(null);

  const quickPrompts = [
    {
      label: 'Wat nu?',
      prompt: WAT_NU_PROMPT,
      icon: Sparkles,
    },
    {
      label: 'Past dit vandaag?',
      prompt: 'Bekijk mijn realistische capaciteit voor vandaag.',
      icon: Calendar,
    },
    {
      label: 'Content-ideeën',
      prompt: 'Brainstorm 3 frisse ideeën voor Mariluna-content rond wat er nu speelt.',
      icon: Compass,
    },
    {
      label: 'Zeg eens eerlijk',
      prompt: 'Daag me uit: bekijk mijn huidige taken en zeg eerlijk of er afleidingen tussen zitten die zich voordoen als productiviteit.',
      icon: ShieldCheck,
    },
    {
      label: 'Doel in kleine stukjes',
      prompt: 'Help me mijn belangrijkste doel op te splitsen in drie rustige, haalbare kleine stappen.',
      icon: Layers,
    },
  ];

  // A conversation starts fresh every day (or when she taps "Nieuw gesprek").
  // Older messages stay saved, they just don't clutter the screen or the prompt.
  const sessionKey = `alchemy_jarvis_session_${assistantWorld}`;
  const [sessionStart, setSessionStart] = useState<string>(() => {
    try { return localStorage.getItem(sessionKey) || ''; } catch { return ''; }
  });
  useEffect(() => {
    try { setSessionStart(localStorage.getItem(sessionKey) || ''); } catch { setSessionStart(''); }
  }, [sessionKey]);
  const startOfToday = (() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.toISOString(); })();
  const sessionFrom = sessionStart > startOfToday ? sessionStart : startOfToday;
  const sessionMessages = messages.filter((m) => m.world === assistantWorld && (m.timestamp || '') >= sessionFrom);
  const startNewConversation = () => {
    const now = new Date().toISOString();
    try { localStorage.setItem(sessionKey, now); } catch { /* fine */ }
    setSessionStart(now);
  };

  const addDaysKey = (d: string, n: number) => { const [y, m, dd] = d.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, dd + n)); return t.toISOString().slice(0, 10); };
  const buildContextPayload = (customContextItem?: any) => {
    // Jarvis receives only the active workspace. The neutral Home context is
    // deliberately not a data scope and must never become a mixed-data prompt.
    const scope = assistantWorld;
    const isPersonal = scope === 'personal';
    const isMariluna = scope === 'mariluna';
    const inScope = (item: { realm?: string }) => item.realm === scope;
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    // Reproductive-health context is sensitive and denied to the AI provider by default.
    // A future explicit permission control may pass allowCycleDataToAI=true.
    const cycleStatus = isPersonal && allowCycleDataToAI && cycleProfile?.trackingEnabled && hasValidCycleAnchor(cycleProfile, todayStr)
      ? calculateCycleStatus(cycleProfile, todayStr)
      : undefined;
    const lunarStatus = getAstronomicalMoonPhase(now);
    const month = now.getMonth() + 1;
    const northernSeason = month >= 3 && month <= 5 ? 'Lente'
      : month >= 6 && month <= 8 ? 'Zomer'
      : month >= 9 && month <= 11 ? 'Herfst' : 'Winter';
    const currentWeek = getIsoWeekKey(now);
    const horizon = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 21);
    const horizonStr = `${horizon.getFullYear()}-${String(horizon.getMonth() + 1).padStart(2, '0')}-${String(horizon.getDate()).padStart(2, '0')}`;
    const rawContextItem = customContextItem || activeContextItem;
    const contextRealm = rawContextItem?.realm || rawContextItem?.world || rawContextItem?.details?.realm;
    const safeContextItem = rawContextItem && contextRealm === scope ? rawContextItem : undefined;

    return {
      currentDate: todayStr,
      currentDayOfWeek: now.toLocaleDateString('nl-NL', { weekday: 'long' }),
      // Without a natural cycle there are no phases: share neither phase nor a made-up cycle day.
      cyclePhase: cycleProfile && usesCyclePhases(cycleProfile) ? cycleStatus?.activePhase : undefined,
      cycleDay: cycleProfile && usesCyclePhases(cycleProfile) ? cycleStatus?.cycleDay : undefined,
      cyclePhaseConfidence: cycleStatus?.phaseConfidence,
      // Hormoonspiraal: geen bloeding, dus enkel haar eigen geschatte lijfritme (wat zij aanduidde).
      bodyRhythm: (() => {
        const est = isPersonal ? estimateRhythm(wellbeing?.bodyRhythm, todayStr) : null;
        if (!est) return undefined;
        const recentSigns = [...new Set((wellbeing?.bodyRhythm?.days || []).filter((d) => d.date >= addDaysKey(todayStr, -3)).flatMap((d) => d.signs.map(signLabel)))];
        return {
          phase: `${est.phase.name} (${est.phase.season})`, day: est.day, cycleLength: est.length, nextPeriodAround: est.nextStart,
          certainty: est.certainty, meaning: est.phase.meaning, planning: est.phase.plan, movement: est.phase.move, food: est.phase.food,
          recentSigns,
        };
      })(),
      moonPhase: lunarStatus.phaseNameNl,
      moonIlluminationPct: lunarStatus.illuminationPct,
      season: northernSeason,
      activeWorld: scope,
      activeContextItem: safeContextItem,
      // Only what matters now: the next three weeks, at most 40 events (a full Google
      // agenda is far too big for one question and made Jarvis refuse in Privé).
      calendarEvents: (calendarEvents || []).filter(inScope)
        .filter((e) => e.date >= todayStr && e.date <= horizonStr)
        .sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime))
        .slice(0, 40)
        .map((e) => ({
        id: e.id, title: e.title, date: e.date, startTime: e.startTime,
        endTime: e.endTime, category: e.category, realm: e.realm,
      })),
      tasks: (tasks || []).filter(inScope).filter((t) => t.status !== 'completed').slice(0, 60).map((t) => ({
        id: t.id, title: t.title, dueDate: t.dueDate, status: t.status,
        priority: t.priority, realm: t.realm, goalId: t.goalId,
        projectId: t.projectId, estimatedDuration: t.estimatedDuration,
      })),
      projects: (projects || []).filter(inScope).map((p) => ({
        id: p.id, title: p.title, status: p.status, realm: p.realm,
        goalId: p.goalId, taskIds: p.taskIds || [], targetDate: p.targetDate,
        description: p.description,
      })),
      ideas: (ideas || []).filter(inScope).filter((i) => isOpenIdea(i)).slice(0, 40).map((i) => ({
        id: i.id, title: i.title, content: (i.content || '').slice(0, 300), pillar: i.contentPillar,
        status: i.status, realm: i.realm, weekFocus: i.weekFocus === currentWeek,
      })),
      goals: (goals || []).filter(inScope).map((g) => ({
        id: g.id, title: g.title, description: g.description, progress: g.progress,
        timeframe: g.timeframe, startDate: g.startDate, endDate: g.endDate,
        targetDate: g.targetDate, realm: g.realm, status: g.status,
        connectedProjectIds: g.connectedProjectIds || [],
        connectedTaskIds: g.connectedTaskIds || [],
      })),
      intentions: (intentions || []).filter(inScope).map((i) => ({
        id: i.id, title: i.title, date: i.date, realm: i.realm,
        status: i.status, completed: i.completed,
      })),
      todayIntention: (intentions || []).find((i) => i.date === todayStr && inScope(i))
        ? (() => {
            const found = (intentions || []).find((i) => i.date === todayStr && inScope(i));
            return found ? { id: found.id, title: found.title, realm: found.realm, status: found.status, completed: found.completed } : undefined;
          })()
        : undefined,
      contentPlan: isMariluna && contentPlan ? {
        quarterTheme: contentPlan.quarterTheme,
        monthlyTheme: contentPlan.monthlyTheme,
        pillars: contentPlan.pillars,
        recentPosts: contentPlan.posts?.slice(-5).map((p) => ({ title: p.title, status: p.status, pillar: p.pillar })),
      } : undefined,
      offerings: isMariluna ? (offerings || []).map((o) => ({
        id: o.id, title: o.title, type: o.type, price: o.price,
        description: o.description, status: o.status,
      })) : [],
      workingHours: isPersonal ? (workLine || `${lifeProfile.workingHoursStart} - ${lifeProfile.workingHoursEnd}`) : undefined,
      preferences: isPersonal ? lifeProfile.preferences : undefined,
      memoryItems: (memories || []).filter(inScope).map((m) => ({
        content: m.content, category: m.category, realm: m.realm,
        type: m.type, status: m.status, confidence: m.confidence, expiresAt: m.expiresAt,
      })),
      // Materiaal thuis en bewaarde workout-video's: geen gezondheidscijfers, enkel Privé.
      homeMovement: isPersonal && wellbeing
        ? {
            equipment: ['Pilates ring', 'Weerstandsbanden', 'Gewichten 1–3 kg', 'Lichaamsgewicht / mat', ...(wellbeing.homeEquipment || [])],
            savedVideos: (wellbeing.savedWorkoutVideos || []).slice(0, 15).map((v) => ({ title: v.title, minutes: v.minutes, kind: v.kindId })),
          }
        : undefined,
      wellbeing: isPersonal && wellbeing?.preferences?.allowWellbeingDataToAI
        ? {
            focusTheme: wellbeing.currentWeeklyMovement?.focusTheme,
            todaySession: wellbeing.currentWeeklyMovement?.sessions?.[0]?.title,
            dietaryStyle: wellbeing.preferences?.foodPreferences?.dietaryStyle,
            movementThisWeek: (() => {
              const week = summarizeWeek(wellbeing.movementHistory, todayStr);
              return {
                minutes: week.minutes,
                strengthSessions: week.strengthCount,
                goalMinutes: wellbeing.preferences?.movementPreferences?.weeklyMinutesGoal ?? 150,
                goalStrength: wellbeing.preferences?.movementPreferences?.weeklyStrengthGoal ?? 2,
              };
            })(),
            allowedToAI: true,
          }
        : undefined,
      // Taste rules only in Privé; what she ate today only with wellbeing permission.
      foodPreferences: isPersonal
        ? (() => {
            const rules = tasteRulesFromProfile(foodProfile);
            const eaten = totalsForDay(nutrition?.foodLog, todayStr);
            return {
              neverEat: rules.neverEat,
              onlyPureedInSoupOrSauce: rules.onlyHidden,
              onlyFruit: rules.fruitAllowed,
              rules: ['No raw vegetables', 'Rice only arroz carolino or risotto', 'Favourite cuisines: Portuguese, Belgian, Italian'],
              goal: nutrition?.nutritionGoal ?? 'lose_gently',
              eatenToday: wellbeing?.preferences?.allowWellbeingDataToAI && eaten.kcal > 0
                ? { kcal: Math.round(eaten.kcal), proteinGrams: Math.round(eaten.protein) }
                : undefined,
            };
          })()
        : undefined,
      // Stijl-spiekbrief alleen in Privé (wordt in Mariluna ook server-side weggefilterd).
      // Mijn kast: enkel namen, soort en notities (geen foto's).
      wardrobe: isPersonal && personalStyle ? piecesForAi(wardrobePieces(personalStyle)).slice(0, 60) : undefined,
      stylePreferences: isPersonal && personalStyle
        ? (() => {
            const shape = resolveShape(personalStyle, latestMeasurementOf(wellbeing?.bodyMeasurementHistory), wellbeing?.progressLogs);
            const guide = SHAPE_GUIDES[shape.code];
            const colours = personalStyle.colourAnalysis;
            return {
              bodyShape: guide.name,
              bodyShapeConfirmed: shape.source === 'saved',
              worksWell: guide.good.map((id) => SILHOUETTES[id].name),
              lessGood: guide.lessGood.map((id) => SILHOUETTES[id].name),
              colourType: colours?.season,
              bestColours: colours?.bestColours.map((c) => c.name),
              avoidNearFace: colours?.avoidColours.map((c) => c.name),
              faceShape: personalStyle.faceShape ? FACE_GUIDES[personalStyle.faceShape].name : undefined,
            };
          })()
        : undefined,
      dailyCheckIns: isPersonal && wellbeing?.preferences?.allowWellbeingDataToAI
        ? (dailyCheckIns || []).slice(0, 10).map((c) => ({
            date: c.date, energy: c.energy, mood: c.mood,
            wakeTime: c.wakeTime, sleepTime: c.sleepTime, notes: c.notes,
          }))
        : undefined,
    };
  };

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen, isThinking]);

  // Auto-trigger response when opened with a user message that has no assistant reply yet
  useEffect(() => {
    if (!isOpen || isThinking || messages.length === 0 || assistantWorld === 'all') return;

    const lastMsg = messages[messages.length - 1];
    if (lastMsg.role === 'user' && lastMsg.world === assistantWorld && lastMsg.id !== lastProcessedMsgIdRef.current) {
      lastProcessedMsgIdRef.current = lastMsg.id;
      setIsThinking(true);

      const context = buildContextPayload();
      const historyPayload = sessionMessages.slice(-12).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      sendChatMessage(historyPayload, context, assistantWorld)
        .then((response) => {
          setIsThinking(false);
          onAddMessage({ ...response, world: assistantWorld });
        })
        .catch((err) => {
          console.error('Error in assistant auto-response:', err);
          setIsThinking(false);
        });
    }
  }, [isOpen, messages, isThinking, activeWorld, assistantWorld]);

  const handleSend = async (customPrompt?: string, customContextItem?: any) => {
    const textToSend = customPrompt || inputText.trim();
    if (!textToSend || isThinking) return;

    const userMessage: AssistantMessage = {
      id: 'msg-' + Date.now(),
      role: 'user',
      content: textToSend,
      timestamp: new Date().toISOString(),
      world: assistantWorld,
    };

    onAddMessage(userMessage);
    if (!customPrompt) setInputText('');
    setIsThinking(true);
    lastProcessedMsgIdRef.current = userMessage.id;

    const context = buildContextPayload(customContextItem);
    const historyPayload = [...sessionMessages.slice(-11), userMessage].map((m) => ({
      role: m.role,
      content: m.content,
    }));

    try {
      const response = await sendChatMessage(historyPayload, context, assistantWorld);
      setIsThinking(false);
      onAddMessage({ ...response, world: assistantWorld });
    } catch (err) {
      console.error('Error sending message:', err);
      setIsThinking(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#1A1816]/30 backdrop-blur-xs transition-opacity">
      <div className="w-full max-w-lg bg-[#FAF8F4] h-full shadow-2xl flex flex-col border-l border-[#E5DFD3] animate-slide-in">
        {/* Drawer Header */}
        <div className="p-4 sm:p-5 border-b border-[#E8E2D6] bg-[#F4EFE6] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#EADFCF] border border-[#D5C6B1] flex items-center justify-center text-[#7E694E] shadow-xs">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-serif text-base font-semibold text-[#2C2825] tracking-wide">
                  Jarvis
                </h2>
              </div>
              <p className="text-xs text-[#7A7167]">
                Denk maar hardop, ik denk mee.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
          {sessionMessages.length > 0 && (
            <button
              type="button"
              id="jarvis-new-conversation"
              onClick={startNewConversation}
              className="whitespace-nowrap px-3 py-1.5 rounded-full text-xs text-[#7A7167] hover:text-[#2C2825] hover:bg-[#EAE4D7] transition cursor-pointer"
            >
              Nieuw gesprek
            </button>
          )}
          <button
            onClick={onClose}
            id="close-assistant-btn"
            className="p-1.5 rounded-full text-[#7A7167] hover:text-[#2C2825] hover:bg-[#EAE4D7] transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          </div>
        </div>

        {activeWorld === 'all' && (
          <div className="px-4 py-4 bg-[#F6F2EB] border-b border-[#EDE7DB] space-y-3">
            <div><p className="text-sm font-medium text-[#2C2825]">Waar wil je met Jarvis werken?</p><p className="text-xs text-[#7A7167] mt-1">Privé en Mariluna blijven gescheiden, dus kies even waar het over gaat.</p></div>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setChosenWorld('personal')} className={`rounded-xl border px-3 py-3 text-sm font-medium transition ${chosenWorld === 'personal' ? 'bg-[#24483F] text-white border-[#24483F]' : 'bg-white text-[#2C2825] border-[#DDD5C7]'}`}>Privé<span className="block text-[10px] font-normal opacity-75 mt-0.5">Jouw leven & welzijn</span></button>
              <button type="button" onClick={() => setChosenWorld('mariluna')} className={`rounded-xl border px-3 py-3 text-sm font-medium transition ${chosenWorld === 'mariluna' ? 'bg-[#5A3548] text-white border-[#5A3548]' : 'bg-white text-[#2C2825] border-[#DDD5C7]'}`}>Mariluna<span className="block text-[10px] font-normal opacity-75 mt-0.5">Ideeën & onderneming</span></button>
            </div>
          </div>
        )}
        {assistantWorld !== 'all' && <div className="px-4 py-2.5 bg-[#F6F2EB] border-b border-[#EDE7DB] overflow-x-auto scrollbar-none flex gap-2">
          {quickPrompts.filter((item) => assistantWorld !== 'personal' || item.label !== 'Content-ideeën').map((item, idx) => (
            <button
              key={idx}
              onClick={() => handleSend(item.prompt)}
              className="flex items-center gap-1.5 shrink-0 px-2.5 py-1 rounded-full text-[11px] bg-[#FFFFFF] border border-[#E0D7C9] text-[#554C42] hover:bg-[#F2ECE1] hover:text-[#2C2825] transition cursor-pointer"
            >
              <item.icon className="w-3 h-3 text-[#A8906E]" />
              <span>{item.label}</span>
            </button>
          ))}
        </div>}

        {/* Message Thread */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {sessionMessages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl p-4 text-xs sm:text-sm leading-relaxed transition-all ${
                    isUser
                      ? 'bg-[#2C2825] text-[#F9F7F2] rounded-tr-xs shadow-xs'
                      : 'bg-[#FFFFFF] text-[#2C2825] border border-[#EAE3D5] rounded-tl-xs shadow-xs'
                  }`}
                >
                  <div className="whitespace-pre-wrap">{isUser ? msg.content : parseChatText(msg.content).map((seg, i) =>
                    seg.bold ? <strong key={i} className="font-semibold">{seg.text}</strong>
                      : seg.italic ? <em key={i}>{seg.text}</em>
                        : <React.Fragment key={i}>{seg.text}</React.Fragment>)}</div>

                  {(msg.content.includes('[Local Privacy Mode Active]') || msg.content.includes('[Lokale modus')) && (
                    <div className="mt-3 pt-3 border-t border-[#EAE3D5]">
                      <p className="text-[11px] text-[#7A7167] mb-2">Jarvis gebruikt momenteel lokale regels. Kies Gemini en geef afzonderlijk toestemming voor deze werkruimte om echte AI-antwoorden te ontvangen.</p>
                      <button type="button" onClick={(event) => { event.preventDefault(); event.stopPropagation(); onOpenSecuritySettings(); }} className="relative z-10 w-full flex items-center justify-center gap-2 rounded-xl bg-[#5A3548] text-white px-3 py-2.5 text-xs font-medium hover:bg-[#70445A] transition cursor-pointer">
                        <ShieldCheck className="w-3.5 h-3.5" /> Configureer Gemini & privacy
                      </button>
                    </div>
                  )}

                  {/* Render Suggested Action Card if provided by AI */}
                  {msg.suggestedAction && (
                    <div className="mt-3 pt-3 border-t border-[#EAE3D5]">
                      <div className="text-[11px] font-medium text-[#8C7654] uppercase tracking-wider mb-1">
                        Voorstel
                      </div>
                      <button
                        onClick={() => onExecuteAction({ ...msg.suggestedAction, workspace: assistantWorld })}
                        className="flex items-center justify-between w-full p-2.5 rounded-xl bg-[#F8F5EE] border border-[#DDD5C7] hover:bg-[#EFE9DD] transition text-left cursor-pointer"
                      >
                        <span className="text-xs font-medium text-[#2C2825]">
                          {msg.suggestedAction.label}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-[#8C7654]" />
                      </button>
                    </div>
                  )}
                </div>
                {!isUser && onSaveToProject && assistantWorld === 'mariluna' && (projects || []).some((pr) => pr.realm === 'mariluna' && pr.status !== 'archived') && (
                  savedMsgIds.includes(msg.id) ? (
                    <span className="jarvis-saved mt-1 px-1 text-[10px] text-[#5F7A55]">✓ Bewaard bij je project</span>
                  ) : savingMsgId === msg.id ? (
                    <div className="mt-1 flex flex-wrap gap-1 px-1">
                      {(projects || []).filter((pr) => pr.realm === 'mariluna' && pr.status !== 'archived').map((pr) => (
                        <button key={pr.id} type="button" className="jarvis-save-pick rounded-full border border-[#DDD4C5] bg-white px-2.5 py-1 text-[10px] text-[#2C2825] cursor-pointer" onClick={() => { onSaveToProject(pr.id, msg.content); setSavedMsgIds((ids) => [...ids, msg.id]); setSavingMsgId(null); }}>
                          {pr.title}
                        </button>
                      ))}
                      <button type="button" className="px-2 py-1 text-[10px] text-[#9E958B] cursor-pointer" onClick={() => setSavingMsgId(null)}>Laat maar</button>
                    </div>
                  ) : (
                    <button type="button" className="jarvis-save mt-1 px-1 text-[10px] text-[#8C7654] underline cursor-pointer" onClick={() => setSavingMsgId(msg.id)}>📎 Bewaar bij project</button>
                  )
                )}
                <span className="text-[10px] text-[#9E958B] mt-1 px-1">
                  {!isUser && msg.spokenBy && <span className="jarvis-spoken-by font-medium text-[#7A7167]">{msg.spokenBy} · </span>}
                  {new Date(msg.timestamp).toLocaleTimeString('nl-BE', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            );
          })}

          {isThinking && (
            <div className="flex items-center gap-2 p-3 bg-[#FFFFFF] border border-[#EAE3D5] rounded-2xl w-fit text-xs text-[#7A7167]">
              <Sparkles className="w-3.5 h-3.5 text-[#C5A880] animate-spin" />
              <span>Jarvis denkt na… dit kan tot een minuut duren.</span>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input Bar */}
        {assistantWorld !== 'all' ? <div className="p-4 border-t border-[#E8E2D6] bg-[#FAF8F4]">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Zeg het maar…"
              className="flex-1 bg-[#FFFFFF] border border-[#D8D0C2] rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-[#2C2825] placeholder-[#9E958B] focus:outline-hidden focus:border-[#8C7654] focus:ring-1 focus:ring-[#8C7654]/40 transition"
            />
            <button
              type="submit"
              disabled={!inputText.trim() || isThinking}
              id="assistant-submit-btn"
              className="p-2.5 rounded-xl bg-[#2C2825] text-[#F9F7F2] hover:bg-[#453E38] disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
          <div className="flex items-center justify-between mt-2 text-[10px] text-[#9A9084] px-1">
            <span>Jarvis • Privacy eerst • Externe AI alleen met toestemming</span>
            <span>Focus: {assistantWorld === 'all' ? 'kies een domein' : assistantWorld === 'mariluna' ? 'Mariluna' : 'Privé'}</span>
          </div>
        </div> : <div className="p-4 border-t border-[#E8E2D6] bg-[#FAF8F4] text-center text-xs text-[#7A7167]">Kies Privé of Mariluna om een gesprek te starten.</div>}
      </div>
    </div>
  );
};
