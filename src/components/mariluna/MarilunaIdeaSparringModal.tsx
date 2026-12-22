import React, { useState, useRef, useEffect } from 'react';
import {
  Sparkles,
  X,
  Send,
  FileText,
  Briefcase,
  CheckSquare,
  Clock,
  Bookmark,
} from 'lucide-react';
import { Idea, ContentPlan, Project, Goal, MarilunaCompass, MarilunaEnergyState } from '../../types';
import { sendChatMessage } from '../../lib/aiService';
import { parseChatText } from '../../lib/chatText';
import { addIdeaItems } from '../../lib/projectIdeaList';
import { compassForJarvis } from '../../lib/marilunaCompass';
import { energyForJarvis } from '../../lib/marilunaEnergy';

interface MarilunaIdeaSparringModalProps {
  isOpen: boolean;
  onClose: () => void;
  idea: Idea | null;
  contentPlan: ContentPlan;
  projects: Project[];
  goals?: Goal[];
  compass?: MarilunaCompass;
  energy?: MarilunaEnergyState;
  onSaveIdeaNotes: (ideaId: string, notes: string) => void;
  onSaveProject?: (project: Partial<Project>) => void;
  onSaveSparringMessages: (ideaId: string, messages: SparringMessage[]) => void;
  onConvertToContent: (idea: Idea, initialTitle?: string, initialNotes?: string) => void;
  onConvertToProject: (idea: Idea, initialTitle?: string, initialDescription?: string) => void;
  onConvertToTask: (idea: Idea, initialTitle?: string) => void;
  onParkIdea: (ideaId: string) => void;
}

interface SparringMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  spokenBy?: string;
  /** Jarvis stelt voor iets te bewaren; pas na een tik gebeurt het echt. */
  saveNote?: { items?: string[]; text?: string; savedTo?: string };
}

const STRATEGIC_PROMPTS = [
  'Help me dit verder te verkennen.',
  'Wat zit hier volgens jou precies achter?',
  'Welke verbanden of mogelijkheden zie je?',
  'Wat is nog onduidelijk of ontbreekt?',
  'Challenge mijn gedachte eens.',
  'Welke verschillende vormen zou dit kunnen krijgen?',
  'Help me de kern hiervan te vinden.',
  'Wat zou een kleine eerste stap kunnen zijn?',
  'Laten we dit voorlopig gewoon onderzoeken.',
];

export const MarilunaIdeaSparringModal: React.FC<MarilunaIdeaSparringModalProps> = ({
  isOpen,
  onClose,
  idea,
  contentPlan,
  projects,
  goals = [],
  compass,
  energy,
  onSaveProject,
  onSaveIdeaNotes,
  onSaveSparringMessages,
  onConvertToContent,
  onConvertToProject,
  onConvertToTask,
  onParkIdea,
}) => {
  const [messages, setMessages] = useState<SparringMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [unchecked, setUnchecked] = useState<Record<string, boolean>>({});

  // Initialize conversation when opened with an idea
  useEffect(() => {
    if (isOpen && idea) {
      const initialGreeting = `Oké, "${idea.title}". Ik denk mee. Waar wil je beginnen: wat je ermee wil bereiken, wat nog wringt, of gewoon even hardop denken?`;

      setMessages(
        idea.sparringMessages && idea.sparringMessages.length > 0
          ? idea.sparringMessages
          : [{
              id: 'sparring-init',
              role: 'assistant',
              content: initialGreeting,
              timestamp: new Date().toISOString(),
            }]
      );
      setInputText('');
    } else {
      setMessages([]);
      setInputText('');
    }
  }, [isOpen, idea?.id]);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isThinking, isOpen]);

  if (!isOpen || !idea) return null;

  const handleSendPrompt = async (promptToSend: string) => {
    if (!promptToSend.trim() || isThinking) return;

    const userMsg: SparringMessage = {
      id: 'usr-' + Date.now(),
      role: 'user',
      content: promptToSend,
      timestamp: new Date().toISOString(),
    };

    const newThread = [...messages, userMsg];
    setMessages(newThread);
    onSaveSparringMessages(idea.id, newThread);
    setInputText('');
    setIsThinking(true);

    try {
      // Alleen Mariluna-gegevens. De server zet Jarvis zelf in sparmodus (mode: 'sparring').
      const today = new Date();
      const context = {
        currentDate: `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`,
        activeWorld: 'mariluna',
        activeContextItem: {
          type: 'idea',
          mode: 'sparring',
          id: idea.id,
          title: idea.title,
          content: idea.content,
          pillar: idea.contentPillar,
          status: idea.status,
          tags: idea.tags,
          realm: 'mariluna',
          existingProjects: (projects || []).filter((p) => p.realm === 'mariluna').map((p) => p.title).slice(0, 15),
          marilunaGoals: (goals || []).filter((g) => g.realm === 'mariluna').map((g) => g.title).slice(0, 10),
          contentPillars: (contentPlan?.pillars || []).map((p: any) => (typeof p === 'string' ? p : p?.name)).filter(Boolean),
          ...(compassForJarvis(compass) ? { compass: compassForJarvis(compass) } : {}),
          ...(energyForJarvis(energy, new Date().toISOString().slice(0, 10)) ? { energyCheck: energyForJarvis(energy, new Date().toISOString().slice(0, 10)) } : {}),
        },
      };
      const historyPayload = newThread.slice(-12).map((m) => ({ role: m.role, content: m.content }));
      const response = await sendChatMessage(historyPayload, context, 'mariluna');
      const assistantMessage: SparringMessage = {
        id: response.id || 'ast-' + Date.now(),
        role: 'assistant',
        content: response.content,
        timestamp: response.timestamp || new Date().toISOString(),
        ...(response.spokenBy ? { spokenBy: response.spokenBy } : {}),
        ...(() => {
          const action = response.suggestedAction;
          if (action?.type !== 'SAVE_NOTE') return {};
          const raw = Array.isArray(action.payload?.items) ? action.payload.items : [action.payload?.text];
          const items = raw.filter((t: unknown): t is string => typeof t === 'string' && t.trim().length > 0).map((t: string) => t.trim().slice(0, 300)).slice(0, 12);
          return items.length ? { saveNote: { items } } : {};
        })(),
      };
      const completedThread = [...newThread, assistantMessage];
      setMessages(completedThread);
      onSaveSparringMessages(idea.id, completedThread);
    } catch (err) {
      console.error('Sparring error:', err);
      const fallbackMessage: SparringMessage = {
        id: 'ast-' + Date.now(),
        role: 'assistant',
        content: 'Jarvis is even niet bereikbaar. Je vraag staat hierboven; probeer het zo nog eens.',
        timestamp: new Date().toISOString(),
      };
      const completedThread = [...newThread, fallbackMessage];
      setMessages(completedThread);
      onSaveSparringMessages(idea.id, completedThread);
    } finally {
      setIsThinking(false);
    }
  };


  // Projecten waaraan dit idee gekoppeld is (via het project of via het idee zelf).
  const linkedProjects = (projects || []).filter((p) =>
    p.realm === 'mariluna' && ((p.ideaIds || []).includes(idea.id) || idea.connectedProjectId === p.id));

  const noteItems = (note?: SparringMessage['saveNote']) => (note?.items?.length ? note.items : note?.text ? [note.text] : []);

  const handleSaveNote = (messageId: string, items: string[]) => {
    const chosen = items.filter((_, idx) => !unchecked[`${messageId}:${idx}`]);
    if (chosen.length === 0) return;
    let savedTo: string;
    if (linkedProjects.length > 0 && onSaveProject) {
      for (const project of linkedProjects) {
        onSaveProject({ id: project.id, ideaList: addIdeaItems(project.ideaList, chosen) });
      }
      savedTo = `Project "${linkedProjects.map((p) => p.title).join('", "')}" → Ideeënlijst`;
    } else {
      const lines = chosen.map((t) => `• ${t}`).join('\n');
      onSaveIdeaNotes(idea.id, idea.sparringNotes?.trim() ? `${idea.sparringNotes.trim()}\n${lines}` : lines);
      savedTo = `Idee "${idea.title}" → Braindump, "Sparringnotities lezen"`;
    }
    const label = `${chosen.length} ${chosen.length === 1 ? 'idee' : 'ideeën'} in ${savedTo}`;
    const updated = messages.map((m) => (m.id === messageId && m.saveNote ? { ...m, saveNote: { ...m.saveNote, savedTo: label } } : m));
    setMessages(updated);
    onSaveSparringMessages(idea.id, updated);
    setSavedNotice(`Bewaard: ${label}`);
    setTimeout(() => setSavedNotice(null), 5000);
  };

  const LIST_PROMPT = 'Zet de concrete ideeën uit ons gesprek kort op een lijstje, zodat ik ze kan bewaren.';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1816]/50 backdrop-blur-xs p-3 sm:p-4">
      <div className="w-full max-w-2xl bg-[#FAF8F4] border border-[#DDD4C5] rounded-3xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden animate-fade-in">
        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b border-[#E8E2D6] bg-[#F4EFE6] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#2C2825] flex items-center justify-center text-[#FAF8F3] shadow-xs">
              <Sparkles className="w-4 h-4 text-[#C5A880]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-serif text-base sm:text-lg font-semibold text-[#2C2825]">
                  Bespreek met Jarvis
                </h2>
                <span className="text-[10px] tracking-wider uppercase px-2 py-0.5 rounded-full bg-[#E5DCCF] text-[#60564C] font-medium">
                  Studio Sparring
                </span>
              </div>
              <p className="text-xs text-[#7A7167]">
                Creatief klankbord voor gedachten, ideeën en mogelijkheden
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Sluiten"
            className="p-1.5 rounded-full text-[#7A7167] hover:text-[#2C2825] hover:bg-[#EAE4D7] transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Current Idea Focus Card */}
        <div className="px-4 py-3 bg-[#FAF8F3] border-b border-[#EAE3D5] shrink-0">
          <div className="p-3 rounded-xl bg-[#FFFFFF] border border-[#E3DBD0] shadow-xs space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase font-semibold text-[#8C7654] tracking-wider">
                Focus Idee
              </span>
              {idea.contentPillar && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#F4EFE6] text-[#6B5E4E] font-medium">
                  {idea.contentPillar}
                </span>
              )}
            </div>
            <h3 className="font-serif text-sm font-semibold text-[#2C2825]">{idea.title}</h3>
            {idea.content && (
              <p className="text-xs text-[#7A7167] line-clamp-2 leading-relaxed">{idea.content}</p>
            )}
          </div>
        </div>

        {/* Strategic Prompt Pills */}
        <div className="px-4 py-2 bg-[#F6F2EB] border-b border-[#EDE7DB] overflow-x-auto scrollbar-none flex gap-1.5 shrink-0">
          {STRATEGIC_PROMPTS.map((prompt, idx) => (
            <button
              key={idx}
              type="button"
              disabled={isThinking}
              onClick={() => handleSendPrompt(prompt)}
              className="shrink-0 px-2.5 py-1 rounded-full text-[11px] bg-[#FFFFFF] border border-[#E0D7C9] text-[#554C42] hover:bg-[#2C2825] hover:text-[#FAF8F3] hover:border-[#2C2825] transition cursor-pointer disabled:opacity-50"
            >
              {prompt}
            </button>
          ))}
        </div>

        {/* Chat Thread */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3.5">
          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div key={msg.id} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                <div
                  className={`max-w-[88%] rounded-2xl p-3.5 text-xs sm:text-sm leading-relaxed transition-all ${
                    isUser
                      ? 'bg-[#2C2825] text-[#F9F7F2] rounded-tr-xs shadow-xs'
                      : 'bg-[#FFFFFF] text-[#2C2825] border border-[#EAE3D5] rounded-tl-xs shadow-xs'
                  }`}
                >
                  <div className="whitespace-pre-wrap">{isUser ? msg.content : parseChatText(msg.content).map((seg, i) =>
                    seg.bold ? <strong key={i} className="font-semibold">{seg.text}</strong>
                      : seg.italic ? <em key={i}>{seg.text}</em>
                        : <React.Fragment key={i}>{seg.text}</React.Fragment>)}</div>
                </div>
                {!isUser && msg.saveNote && noteItems(msg.saveNote).length > 0 && (
                  <div className="max-w-[88%] mt-2 rounded-xl border border-[#DDD5C7] bg-[#F8F5EE] p-3 text-xs space-y-2">
                    {msg.saveNote.savedTo ? (
                      <p className="sparring-saved-to text-[#2E4F2C] font-medium">✓ Bewaard: {msg.saveNote.savedTo}</p>
                    ) : (
                      <>
                        <ul className="space-y-1">
                          {noteItems(msg.saveNote).map((text, idx) => (
                            <li key={idx}>
                              <label className="flex items-start gap-2 text-[#554C42] cursor-pointer">
                                <input type="checkbox" className="mt-0.5" checked={!unchecked[`${msg.id}:${idx}`]} onChange={() => setUnchecked((u) => ({ ...u, [`${msg.id}:${idx}`]: !u[`${msg.id}:${idx}`] }))} />
                                <span>{text}</span>
                              </label>
                            </li>
                          ))}
                        </ul>
                        <button type="button" onClick={() => handleSaveNote(msg.id, noteItems(msg.saveNote))} className="sparring-save-note rounded-lg bg-[#5A3548] text-white px-3 py-1.5 font-medium hover:bg-[#70445A] transition cursor-pointer">
                          {linkedProjects.length > 0 ? `Zet op ideeënlijst van "${linkedProjects[0].title}"` : 'Bewaar bij dit idee'}
                        </button>
                      </>
                    )}
                  </div>
                )}
                {!isUser && msg.spokenBy && (
                  <span className="sparring-spoken-by text-[10px] text-[#7A7167] mt-1 px-1">{msg.spokenBy}</span>
                )}
              </div>
            );
          })}

          {isThinking && (
            <div className="flex items-center gap-2 text-xs text-[#8C7654] italic p-2">
              <Sparkles className="w-3.5 h-3.5 animate-spin" />
              <span>Jarvis denkt mee… even geduld.</span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Feedback / Notification Bar */}
        {savedNotice && (
          <div className="bg-[#D9E4D4] text-[#2E4F2C] text-xs px-4 py-1.5 text-center font-medium shrink-0 animate-fade-in">
            ✓ {savedNotice}
          </div>
        )}

        {/* Actions After Sparring Bar */}
        <div className="p-3 bg-[#F2ECE1] border-t border-[#E5DFD3] shrink-0">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7A6E60] mb-2 flex items-center justify-between">
            <span>Vervolgacties na Sparring</span>
            <span className="text-[10px] normal-case text-[#8C7654] italic">
              Jij behoudt altijd de controle
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
            <button
              type="button"
              onClick={() => handleSendPrompt(LIST_PROMPT)}
              className="flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#FFFFFF] border border-[#DDD4C5] text-[#2C2825] text-[11px] font-medium hover:bg-[#FAF8F3] transition shadow-2xs cursor-pointer"
              title="Jarvis zet de ideeën uit dit gesprek op een lijstje; jij kiest wat je bewaart"
            >
              <Bookmark className="w-3 h-3 text-[#8C7654]" />
              <span>Ideeën oplijsten</span>
            </button>

            <button
              type="button"
              onClick={() => onConvertToContent(idea, idea.title, idea.content)}
              className="flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#2C2825] text-[#FAF8F3] text-[11px] font-medium hover:bg-[#433D37] transition shadow-2xs cursor-pointer"
              title="Zet dit idee om naar een contentbericht"
            >
              <FileText className="w-3 h-3 text-[#C5A880]" />
              <span>Maak content</span>
            </button>

            <button
              type="button"
              onClick={() => onConvertToProject(idea, idea.title, idea.content)}
              className="flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#FFFFFF] border border-[#DDD4C5] text-[#2C2825] text-[11px] font-medium hover:bg-[#FAF8F3] transition shadow-2xs cursor-pointer"
              title="Maak hier een volwaardig project van"
            >
              <Briefcase className="w-3 h-3 text-[#8C7654]" />
              <span>Maak project</span>
            </button>

            <button
              type="button"
              onClick={() => onConvertToTask(idea, `Werk idee uit: ${idea.title}`)}
              className="flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#FFFFFF] border border-[#DDD4C5] text-[#2C2825] text-[11px] font-medium hover:bg-[#FAF8F3] transition shadow-2xs cursor-pointer"
              title="Maak hier een concrete taak van"
            >
              <CheckSquare className="w-3 h-3 text-[#8C7654]" />
              <span>Maak taak</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onParkIdea(idea.id);
                onClose();
              }}
              className="col-span-2 sm:col-span-1 flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#FFFFFF] border border-[#DDD4C5] text-[#7A7167] text-[11px] font-medium hover:bg-[#FAF8F3] transition shadow-2xs cursor-pointer"
              title="Parkeer dit idee voor een later moment"
            >
              <Clock className="w-3 h-3 text-[#8C7654]" />
              <span>Plan voor later</span>
            </button>
          </div>
        </div>

        {/* Chat Input */}
        <div className="p-3 bg-[#FAF8F3] border-t border-[#E8E2D6] shrink-0">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendPrompt(inputText);
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Stel een vraag, vraag om feedback of daag Alchemy uit..."
              disabled={isThinking}
              className="flex-1 bg-[#FFFFFF] border border-[#DDD4C5] rounded-xl px-3.5 py-2 text-xs text-[#2C2825] focus:outline-none focus:border-[#8C7654] disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={!inputText.trim() || isThinking}
              className="p-2 rounded-xl bg-[#2C2825] text-[#FAF8F3] hover:bg-[#433D37] transition disabled:opacity-40 cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
