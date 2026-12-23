import React, { useState } from 'react';
import { useHistoryState } from '../../lib/useHistoryState';
import {
  Briefcase,
  Lightbulb,
  Package,
  Plus,
  CheckCircle2,
  Sparkles,
  Edit2,
  Trash2,
  Search,
  X,
  Compass,
  ArrowLeft,
  Target,
  Megaphone,
  Bell,
  FolderOpen,
} from 'lucide-react';
import {
  ContentPlan,
  ContentPost,
  Project,
  Task,
  Idea,
  Goal,
  MarilunaAdminState,
  MarilunaOffering,
  Language,
  MarilunaCompass,
  MarilunaEnergyState,
} from '../../types';
import { MarilunaContentSection } from '../mariluna/MarilunaContentSection';
import { MarilunaIdeaSanctuary } from '../mariluna/MarilunaIdeaSanctuary';
import { MarilunaWeekFocusCard } from '../mariluna/MarilunaWeekFocusCard';
import type { CycleHint } from '../MoonRhythmStrip';
import { MarilunaIdeaSparringModal } from '../mariluna/MarilunaIdeaSparringModal';
import { MarilunaCompassSection } from '../mariluna/MarilunaCompassSection';
import { MarilunaEnergySection } from '../mariluna/MarilunaEnergySection';
import { MarilunaNowCard } from '../mariluna/MarilunaNowCard';
import { MarilunaProjectsSection } from '../mariluna/MarilunaProjectsSection';
import { MarilunaStrategySection } from '../mariluna/MarilunaStrategySection';
import {
  ConvertToContentModal,
  ConvertToProjectModal,
  ConvertToTaskModal,
} from '../mariluna/IdeaConversionModals';
import { getLocalCalendarDateString } from '../../lib/calendarDate';
import { validateOfferingInput } from '../../lib/offeringValidation';
import { filterMarilunaOfferings } from '../../lib/offeringFilters';
import { RemindersPanel } from '../reminders/RemindersPanel';
import type { LifeReminderState } from '../../lib/lifeReminders';

export type MarilunaSubTab =
  | 'compass'
  | 'overview'
  | 'content'
  | 'projects'
  | 'brainstorm'
  | 'strategy'
  | 'offerings'
  | 'admin';

interface MarilunaHubViewProps {
  lifeReminders?: LifeReminderState;
  onUpdateLifeReminders?: (next: LifeReminderState) => void;
  contentPlan: ContentPlan;
  onAddContentPost: (post: Partial<ContentPost>) => void;
  onUpdateContentPlan?: (plan: ContentPlan) => void;
  projects: Project[];
  onSaveProject?: (project: Partial<Project>) => void;
  onDeleteProject?: (projectId: string) => void;
  tasks: Task[];
  onToggleTask?: (taskId: string) => void;
  onSaveTask?: (task: Partial<Task>) => void;
  ideas?: Idea[];
  /** Only set when the owner opted in; carries the phase name and a tip, never cycle dates. */
  cycleHint?: CycleHint;
  /** Opens directly on a sub-section, e.g. from a home-screen shortcut. */
  initialSubTab?: MarilunaSubTab;
  onSaveIdea?: (idea: Partial<Idea>) => void;
  onArchiveIdea?: (ideaId: string) => void;
  onDeleteIdea?: (ideaId: string) => void;
  onConvertToProject?: (ideaId: string) => void;
  goals?: Goal[];
  compass?: MarilunaCompass;
  energy?: MarilunaEnergyState;
  onUpdateEnergy?: (energy: MarilunaEnergyState) => void;
  onUpdateCompass?: (compass: MarilunaCompass) => void;
  onSaveGoal?: (goal: Partial<Goal>) => void;
  onDeleteGoal?: (goalId: string) => void;
  onToggleMilestone?: (goalId: string, milestoneId: string) => void;
  adminState?: MarilunaAdminState;
  onUpdateAdminState?: (admin: MarilunaAdminState) => void;
  offerings?: MarilunaOffering[];
  onUpdateOfferings?: (offerings: MarilunaOffering[]) => void;
  onOpenAssistantWithPrompt: (prompt: string) => void;
  lang?: Language;
}

export const MarilunaHubView: React.FC<MarilunaHubViewProps> = ({
  lifeReminders,
  onUpdateLifeReminders,
  contentPlan,
  onAddContentPost,
  onUpdateContentPlan,
  projects,
  onSaveProject,
  onDeleteProject,
  tasks,
  onToggleTask,
  onSaveTask,
  ideas = [],
  onSaveIdea,
  cycleHint,
  initialSubTab,
  onArchiveIdea,
  onDeleteIdea,
  onConvertToProject,
  goals = [],
  compass,
  energy,
  onUpdateEnergy,
  onUpdateCompass,
  onSaveGoal,
  onDeleteGoal,
  onToggleMilestone,
  offerings = [],
  onUpdateOfferings,
  onOpenAssistantWithPrompt,
  lang = 'nl',
}) => {
  const isNl = lang === 'nl';
  // Vier plekken: Kompas, Ideeën, Nu bezig, Aanbod. Oude tabbladen (overzicht,
  // content, strategie) leven nu binnen 'Nu bezig'.
  // Mariluna is een opbergkast: 'projects' is de kast zelf (wat loopt + vakjes),
  // elk vakje opent één plek met een knop terug.
  const [activeSubTab, setActiveSubTab] = useHistoryState<MarilunaSubTab>('mariluna', initialSubTab ?? 'projects');




  // Content post modal state
  const [] = useState(false);
  const [] = useState('');
  const [] = useState<ContentPost['platform']>('Instagram');
  const [] = useState(contentPlan.pillars[0] || 'Atelier & Craft');
  const [] = useState<ContentPost['format']>('Carousel');
  const [] = useState('');
  const [] = useState('');

  // Brainstorm quick idea state
  const [] = useState('');
  const [] = useState('');
  const [] = useState('strategy');
  const [] = useState('');

  // Project modal state
  const [] = useState(false);
  const [] = useState('');
  const [] = useState('');
  const [] = useState('');
  const [] = useState<'high' | 'normal' | 'low'>('normal');


  // Offering Modal & Search state
  const [isOfferingModalOpen, setIsOfferingModalOpen] = useState(false);
  const [editingOfferingId, setEditingOfferingId] = useState<string | null>(null);
  const [offeringSearchQuery, setOfferingSearchQuery] = useState('');
  const [offeringTypeFilter, setOfferingTypeFilter] = useState<'all' | MarilunaOffering['type']>('all');
  const [offeringStatusFilter, setOfferingStatusFilter] = useState<'all' | MarilunaOffering['status']>('all');
  const [offeringTitle, setOfferingTitle] = useState('');
  const [offeringType, setOfferingType] = useState<MarilunaOffering['type']>('service');
  const [offeringPrice, setOfferingPrice] = useState<number | ''>('');
  const [offeringDesc, setOfferingDesc] = useState('');
  const [offeringDeliverables, setOfferingDeliverables] = useState('');
  const [offeringStatus, setOfferingStatus] = useState<MarilunaOffering['status']>('draft');
  const [offeringFormError, setOfferingFormError] = useState<string | null>(null);

  const handleOpenNewOffering = () => {
    setEditingOfferingId(null);
    setOfferingTitle('');
    setOfferingType('service');
    setOfferingPrice('');
    setOfferingDesc('');
    setOfferingDeliverables('');
    setOfferingStatus('draft');
    setOfferingFormError(null);
    setIsOfferingModalOpen(true);
  };

  const handleOpenEditOffering = (off: MarilunaOffering) => {
    setEditingOfferingId(off.id);
    setOfferingTitle(off.title);
    setOfferingType(off.type);
    setOfferingPrice(off.price !== undefined && off.price !== null ? off.price : '');
    setOfferingDesc(off.description || '');
    setOfferingDeliverables((off.deliverables || []).join('\n'));
    setOfferingStatus(off.status || 'draft');
    setOfferingFormError(null);
    setIsOfferingModalOpen(true);
  };

  // Sparring & Idea Conversion state
  const [sparringIdea, setSparringIdea] = useState<Idea | null>(null);
  const [isSparringOpen, setIsSparringOpen] = useState(false);
  const [convertingContentIdea, setConvertingContentIdea] = useState<Idea | null>(null);
  const [convertingProjectIdea, setConvertingProjectIdea] = useState<Idea | null>(null);
  const [convertingTaskIdea, setConvertingTaskIdea] = useState<Idea | null>(null);

  const handleSparringOpen = (idea: Idea) => {
    setSparringIdea(idea);
    setIsSparringOpen(true);
  };

  const handleSaveSparringMessages = (ideaId: string, sparringMessages: { id: string; role: 'user' | 'assistant'; content: string; timestamp: string }[]) => {
    if (!onSaveIdea) return;
    const target = ideas.find((item) => item.id === ideaId);
    if (!target) return;
    onSaveIdea({
      ...target,
      sparringMessages,
      lastRevisitedAt: getLocalCalendarDateString(),
    });
  };

  const handleSaveIdeaNotes = (ideaId: string, sparringNotes: string) => {
    if (!onSaveIdea) return;
    const target = ideas.find((i) => i.id === ideaId);
    if (target) {
      onSaveIdea({
        ...target,
        sparringNotes,
        lastRevisitedAt: getLocalCalendarDateString(),
      });
    }
  };

  const handleParkIdea = (ideaId: string) => {
    if (!onSaveIdea) return;
    const target = ideas.find((i) => i.id === ideaId);
    if (target) {
      onSaveIdea({
        ...target,
        status: 'parked',
        lastRevisitedAt: getLocalCalendarDateString(),
      });
    }
  };

  const handleStartConvertToContent = (idea: Idea) => {
    setConvertingContentIdea(idea);
  };

  const handleConfirmConvertToContent = (post: ContentPost, ideaId: string) => {
    onAddContentPost(post);
    if (onSaveIdea) {
      const target = ideas.find((i) => i.id === ideaId);
      if (target) {
        const prevRelated = target.relatedContentIds || [];
        onSaveIdea({
          ...target,
          status: 'converted',
          convertedToType: 'content',
          relatedContentIds: [...prevRelated, post.id],
          lastRevisitedAt: getLocalCalendarDateString(),
        });
      }
    }
    setConvertingContentIdea(null);
    setIsSparringOpen(false);
  };

  const handleStartConvertToProject = (idea: Idea) => {
    setConvertingProjectIdea(idea);
  };

  const handleConfirmConvertToProject = (proj: Partial<Project>, ideaId: string) => {
    if (onSaveProject) {
      onSaveProject(proj);
    }
    if (onSaveIdea) {
      const target = ideas.find((i) => i.id === ideaId);
      if (target) {
        onSaveIdea({
          ...target,
          status: 'converted',
          convertedToType: 'project',
          connectedProjectId: proj.id,
          lastRevisitedAt: getLocalCalendarDateString(),
        });
      }
    }
    setConvertingProjectIdea(null);
    setIsSparringOpen(false);
  };

  const handleStartConvertToTask = (idea: Idea) => {
    setConvertingTaskIdea(idea);
  };

  const handleConfirmConvertToTask = (task: Partial<Task>, ideaId: string) => {
    if (onSaveTask) {
      onSaveTask(task);
    }
    if (onSaveIdea) {
      const target = ideas.find((i) => i.id === ideaId);
      if (target) {
        onSaveIdea({
          ...target,
          status: 'converted',
          convertedToType: 'task',
          assignedTaskId: task.id,
          lastRevisitedAt: getLocalCalendarDateString(),
        });
      }
    }
    setConvertingTaskIdea(null);
    setIsSparringOpen(false);
  };

  // Handlers



  const handleSaveOffering = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateOfferings) return;

    const validationError = validateOfferingInput({
      title: offeringTitle,
      price: offeringPrice,
      description: offeringDesc,
      deliverables: offeringDeliverables,
    });
    if (validationError) {
      const messages: Record<typeof validationError, string> = {
        title_required: isNl ? 'Geef je dienst of aanbod een naam.' : 'Enter a name for this offering.',
        title_too_long: isNl ? 'De naam mag maximaal 120 tekens bevatten.' : 'The name can contain up to 120 characters.',
        price_invalid: isNl ? 'Vul een geldige, niet-negatieve prijs in.' : 'Enter a valid non-negative price.',
        description_too_long: isNl ? 'De beschrijving mag maximaal 3000 tekens bevatten.' : 'The description can contain up to 3000 characters.',
        too_many_deliverables: isNl ? 'Je kunt maximaal 30 inbegrepen onderdelen toevoegen.' : 'You can add up to 30 deliverables.',
        deliverable_too_long: isNl ? 'Elk inbegrepen onderdeel mag maximaal 160 tekens bevatten.' : 'Each deliverable can contain up to 160 characters.',
      };
      setOfferingFormError(messages[validationError]);
      return;
    }

    const parsedPrice = offeringPrice === '' ? undefined : offeringPrice;
    setOfferingFormError(null);

    if (editingOfferingId) {
      const updated = offerings.map((o) =>
        o.id === editingOfferingId
          ? {
              ...o,
              title: offeringTitle.trim(),
              type: offeringType,
              price: parsedPrice,
              description: offeringDesc.trim(),
              deliverables: offeringDeliverables.split('\n').map((item) => item.trim()).filter(Boolean),
              status: offeringStatus,
            }
          : o
      );
      onUpdateOfferings(updated);
    } else {
      const newOff: MarilunaOffering = {
        id: 'off-' + Date.now(),
        title: offeringTitle.trim(),
        type: offeringType,
        price: parsedPrice,
        description: offeringDesc.trim(),
        deliverables: offeringDeliverables.split('\n').map((item) => item.trim()).filter(Boolean),
        status: offeringStatus,
      };
      onUpdateOfferings([...offerings, newOff]);
    }

    setEditingOfferingId(null);
    setOfferingTitle('');
    setOfferingPrice('');
    setOfferingDesc('');
    setOfferingDeliverables('');
    setOfferingStatus('draft');
    setIsOfferingModalOpen(false);
  };

  const handleDeleteOffering = (offeringId: string) => {
    if (!onUpdateOfferings) return;
    if (
      window.confirm(
        isNl
          ? 'Weet je zeker dat je dit product of deze dienst wilt verwijderen?'
          : 'Are you sure you want to delete this offering?'
      )
    ) {
      onUpdateOfferings(offerings.filter((o) => o.id !== offeringId));
    }
  };

  return (
    <div className="space-y-7 pb-24 text-[var(--text-primary)]">
      <header className="rounded-3xl border border-[#873F5B] bg-gradient-to-br from-[#59324F] via-[#321F32] to-[#211B27] text-[#F0EBDD] p-5 shadow-md">
        {activeSubTab === 'projects' ? (
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="font-serif text-2xl font-normal tracking-tight">Mariluna</h1>
              <p className="mt-1 text-xs text-[#D1A9B9]">Je opbergkast. Wat je moet doen, staat vanzelf op Vandaag.</p>
            </div>
            <button
              type="button"
              onClick={() => onOpenAssistantWithPrompt('Wees mijn creatieve Mariluna-sparringpartner. Help me een ruwe gedachte onderzoeken, verbanden leggen met eerdere ideeën, vragen stellen en er samen structuur in brengen. Forceer geen zakelijke strategie; begin bij wat ik vertel.')}
              className="flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--accent-secondary)] bg-[var(--accent-secondary)]/15 px-3 py-1.5 text-xs font-medium hover:bg-[var(--accent-secondary)]/25 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 text-[var(--accent-secondary)]" /> Sparren
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <button type="button" id="mariluna-back" onClick={() => setActiveSubTab('projects')} aria-label="Terug naar de kast" className="rounded-full border border-[#873F5B] p-2 hover:bg-[#563044] cursor-pointer"><ArrowLeft className="h-4 w-4" /></button>
            <h1 className="font-serif text-2xl font-normal tracking-tight">{({ compass: 'Kompas', brainstorm: 'Braindump', offerings: 'Aanbod & energie', strategy: 'Doelen', content: 'Contentplanner', overview: 'Alle projecten', projects: 'Mariluna', admin: "Abo's & admin" } as Record<string, string>)[activeSubTab]}</h1>
          </div>
        )}
      </header>

      {/* ============================================================ */}
      {/* 3. PROJECTEN                                                 */}
      {/* ============================================================ */}
      {activeSubTab === 'projects' && (
        <div className="space-y-5" id="mariluna-now">
          <MarilunaNowCard projects={projects} tasks={tasks} onSaveTask={onSaveTask} onSaveProject={onSaveProject} onToggleTask={onToggleTask} compass={compass} energy={energy} />
          <div className="grid grid-cols-2 gap-3" id="mariluna-shelves">
            {([
              { id: 'brainstorm', label: 'Braindump', hint: `${ideas.filter((i) => i.realm !== 'personal' && i.status !== 'archived').length} ideeën`, icon: Lightbulb },
              { id: 'compass', label: 'Kompas', hint: compass?.card ? 'wie je bent' : 'nog invullen', icon: Compass },
              { id: 'offerings', label: 'Aanbod & energie', hint: `${offerings.length} in je aanbod`, icon: Package },
              { id: 'overview', label: 'Alle projecten', hint: (() => { const n = projects.filter((p) => p.realm === 'mariluna').length; return n === 1 ? '1 project' : `${n} projecten`; })(), icon: FolderOpen },
              { id: 'strategy', label: 'Doelen', hint: (() => { const n = goals.filter((g) => g.realm === 'mariluna').length; return n === 1 ? '1 doel' : `${n} doelen`; })(), icon: Target },
              { id: 'content', label: 'Contentplanner', hint: `${contentPlan.posts.length} posts`, icon: Megaphone },
              { id: 'admin', label: "Abo's & admin", hint: 'wat je betaalt, wat Jarvis onthoudt', icon: Bell },
            ] as { id: MarilunaSubTab; label: string; hint: string; icon: React.FC<{ className?: string }> }[]).map((t) => (
              <button key={t.id} type="button" data-shelf={t.id} onClick={() => { setActiveSubTab(t.id); window.scrollTo({ top: 0 }); }}
                className="flex flex-col items-start gap-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4 text-left hover:border-[#B07AA1] cursor-pointer">
                <t.icon className="h-4 w-4 text-[#B07AA1]" />
                <span className="text-sm font-medium text-[var(--text-primary)]">{t.label}</span>
                <span className="text-[11px] text-[var(--text-secondary)]">{t.hint}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {activeSubTab === 'compass' && (
        <MarilunaCompassSection compass={compass} onUpdate={onUpdateCompass || (() => {})} />
      )}

      {activeSubTab === 'overview' && (
        <div className="space-y-6">
          <MarilunaProjectsSection
            projects={projects}
            tasks={tasks}
            goals={goals}
            ideas={ideas}
            contentPosts={contentPlan.posts}
            onSaveProject={onSaveProject || (() => {})}
            onSaveIdea={onSaveIdea}
            onDeleteProject={onDeleteProject}
            onSaveTask={onSaveTask || (() => {})}
            onToggleTask={onToggleTask || (() => {})}
            onAddContentPost={onAddContentPost}
            onOpenAssistantWithPrompt={onOpenAssistantWithPrompt}
            isNl={isNl}
          />

        </div>
      )}

      {activeSubTab === 'admin' && onUpdateLifeReminders && (
        <RemindersPanel realm="mariluna" state={lifeReminders || {}} onChange={onUpdateLifeReminders} />
      )}

      {activeSubTab === 'strategy' && (
        <div className="space-y-6">
              <MarilunaStrategySection
                goals={goals}
                projects={projects}
                tasks={tasks}
                contentPosts={contentPlan.posts}
                ideas={ideas}
                contentPlan={contentPlan}
                onSaveGoal={onSaveGoal || (() => {})}
                onDeleteGoal={onDeleteGoal}
                onSaveProject={onSaveProject || (() => {})}
                onToggleTask={onToggleTask || (() => {})}
                onUpdateContentPlan={onUpdateContentPlan}
                onOpenAssistantWithPrompt={onOpenAssistantWithPrompt}
                onSelectProject={() => setActiveSubTab('overview')}
                isNl={isNl}
              />
        </div>
      )}

      {activeSubTab === 'content' && (
        <div className="space-y-6">
              <MarilunaContentSection
                contentPlan={contentPlan}
                onUpdateContentPlan={onUpdateContentPlan || (() => {})}
                onAddContentPost={onAddContentPost}
                projects={projects}
                ideas={ideas}
                offerings={offerings}
                onOpenSparring={handleSparringOpen}
                cycleHint={cycleHint}
                isNl={isNl}
              />
        </div>
      )}

      {/* ============================================================ */}
      {/* 6. BRAINSTORM & SPARRING (Idea Sanctuary)                    */}
      {/* ============================================================ */}
      {activeSubTab === 'brainstorm' && (
        <div className="space-y-6">
        <MarilunaIdeaSanctuary
          ideas={ideas}
          contentPlan={contentPlan}
          projects={projects}
          tasks={tasks}
          onSaveIdea={onSaveIdea || (() => {})}
          onArchiveIdea={onArchiveIdea}
          onDeleteIdea={onDeleteIdea}
          onMoveToPrive={(idea) => onSaveIdea?.({
            id: idea.id,
            realm: 'personal',
            // Business links do not travel into Privé.
            connectedProjectId: undefined,
            contentPillar: undefined,
            relatedContentIds: [],
            weekFocus: undefined,
          })}
          onOpenSparring={handleSparringOpen}
          onConvertToContent={handleStartConvertToContent}
          onConvertToProject={handleStartConvertToProject}
          onConvertToTask={handleStartConvertToTask}
          isNl={isNl}
        />
        <MarilunaWeekFocusCard ideas={ideas} onSaveIdea={onSaveIdea} onAskJarvis={onOpenAssistantWithPrompt} />
        </div>
      )}

      {/* ============================================================ */}
      {/* 8. PRODUCTEN & DIENSTEN                                      */}
      {/* ============================================================ */}
      {activeSubTab === 'offerings' && (
        <div className="space-y-5">
          <MarilunaEnergySection energy={energy} onUpdate={onUpdateEnergy || (() => {})} />
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-serif text-xl font-normal text-[var(--text-primary)]">
                {isNl ? 'Jouw diensten & aanbod' : 'Your services & offerings'}
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                {isNl ? 'Voeg je aanbod toe, pas het aan en experimenteer met prijzen en inhoud.' : 'Add, edit and experiment with your services, prices and packages.'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleOpenNewOffering}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--text-primary)] text-[var(--surface-1)] text-xs font-medium hover:bg-[#433D37] transition shadow-xs cursor-pointer self-start sm:self-auto"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isNl ? 'Aanbod toevoegen' : 'Add Offering'}</span>
            </button>
          </div>

          {/* Search & Filter Bar */}
          {offerings.length > 0 && (
            <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between bg-[var(--surface-1)] p-2.5 rounded-2xl border border-[var(--border-subtle)]">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#9E9589]" />
                <input
                  type="text"
                  placeholder={isNl ? 'Zoek op titel of beschrijving...' : 'Search by title or description...'}
                  value={offeringSearchQuery}
                  onChange={(e) => setOfferingSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-[var(--surface-1)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-secondary)]"
                />
              </div>
              <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0">
                {['all', 'service', 'package', 'bespoke', 'product', 'workshop'].map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setOfferingTypeFilter(t)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition cursor-pointer capitalize whitespace-nowrap ${
                      offeringTypeFilter === t
                        ? 'bg-[var(--text-primary)] text-[var(--surface-1)]'
                        : 'bg-[#D1A9B9]/20 text-[#E8DCC7] hover:bg-[#D1A9B9]/35'
                    }`}
                  >
                    {t === 'all'
                      ? isNl ? 'Alles' : 'All'
                      : t === 'service'
                      ? isNl ? 'Dienst' : 'Service'
                      : t === 'package'
                      ? isNl ? 'Pakket' : 'Package'
                      : t === 'bespoke'
                      ? isNl ? 'Maatwerk' : 'Bespoke'
                      : t === 'product'
                      ? isNl ? 'Product' : 'Product'
                      : isNl ? 'Workshop' : 'Workshop'}
                  </button>
                ))}
              </div>
            </div>
          )}
          {offerings.length > 0 && (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">{isNl ? 'Status' : 'Status'}</span>
              {(['all', 'active', 'draft', 'archived'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setOfferingStatusFilter(status)}
                  aria-pressed={offeringStatusFilter === status}
                  className={`px-2.5 py-1 rounded-full border text-[11px] transition cursor-pointer ${
                    offeringStatusFilter === status
                      ? 'border-[var(--accent-secondary)] bg-[var(--accent-secondary)]/15 text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--surface-2)]'
                  }`}
                >
                  {status === 'all' ? (isNl ? 'Alle statussen' : 'All statuses')
                    : status === 'active' ? (isNl ? 'Actief' : 'Active')
                    : status === 'draft' ? (isNl ? 'Concept' : 'Draft')
                    : (isNl ? 'Archief' : 'Archived')}
                </button>
              ))}
            </div>
          )}

          {offerings.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] p-10 text-center space-y-2">
              <p className="text-xs text-[var(--text-secondary)] italic">
                {isNl ? 'Je aanbod is nog leeg. Voeg je eerste dienst toe wanneer je er klaar voor bent.' : 'Your catalogue is empty. Add your first service whenever you are ready.'}
              </p>
              <button
                type="button"
                onClick={handleOpenNewOffering}
                className="text-xs text-[var(--accent-secondary)] font-medium hover:underline cursor-pointer"
              >
                {isNl ? '+ Eerste dienst toevoegen' : '+ Add your first service'}
              </button>
            </div>
          ) : (
            (() => {
              const filteredOfferings = filterMarilunaOfferings(offerings, {
                query: offeringSearchQuery,
                type: offeringTypeFilter,
                status: offeringStatusFilter,
              });

              if (filteredOfferings.length === 0) {
                return (
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-8 text-center text-xs text-[var(--text-secondary)]">
                    {isNl ? 'Geen producten of diensten gevonden voor deze filter.' : 'No offerings found for this filter.'}
                  </div>
                );
              }

              return (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  {filteredOfferings.map((off) => (
                    <div
                      key={off.id}
                      data-offering={off.id}
                      className="group relative rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4 space-y-2 shadow-xs flex flex-col justify-between hover:border-[var(--accent-secondary)] transition"
                    >
                      <button
                        type="button"
                        onClick={() => handleOpenEditOffering(off)}
                        className="space-y-2 text-left cursor-pointer"
                        aria-label={`${off.title} openen en aanpassen`}
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="font-serif text-base font-medium text-[var(--text-primary)] w-full">{off.title}</h4>
                          <span className="text-[10px] uppercase font-semibold px-2 py-0.5 rounded-md bg-[var(--surface-1)] text-[var(--text-secondary)] border border-[var(--border-subtle)] shrink-0">
                            {({ service: 'Dienst', package: 'Pakket', bespoke: 'Maatwerk', product: 'Product', workshop: 'Workshop' } as Record<string, string>)[off.type] || off.type}
                          </span>
                          <span className={`text-[9px] uppercase font-semibold px-2 py-0.5 rounded-md shrink-0 ${off.status === 'active' ? 'bg-emerald-900/30 text-emerald-300' : off.status === 'archived' ? 'bg-[var(--surface-2)] text-[var(--text-muted)]' : 'bg-amber-900/25 text-amber-200'}`}>
                            {off.status === 'active' ? (isNl ? 'Actief' : 'Active') : off.status === 'archived' ? (isNl ? 'Archief' : 'Archived') : (isNl ? 'Concept' : 'Draft')}
                          </span>
                        </div>
                        {off.description && (
                          <p className="text-xs text-[var(--text-secondary)] leading-relaxed line-clamp-3">{off.description}</p>
                        )}
                        {off.deliverables && off.deliverables.length > 0 && (
                          <ul className="space-y-1 pt-1">
                            {off.deliverables.slice(0, 4).map((item, index) => (
                              <li key={index} className="flex items-start gap-2 text-[11px] text-[var(--text-secondary)]">
                                <CheckCircle2 className="w-3 h-3 mt-0.5 shrink-0 text-[var(--accent-secondary)]" />
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </button>

                      <div className="pt-2 border-t border-[#EAE2D3]/60 flex items-center justify-between">
                        <div className="font-mono text-sm font-semibold text-[var(--text-primary)]">
                          {off.price !== undefined && off.price !== null && !isNaN(off.price) ? (
                            `€${off.price}`
                          ) : (
                            <span className="text-xs font-sans font-normal text-[#9E9589] italic">
                              {isNl ? 'Geen prijs' : 'No price'}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenEditOffering(off)}
                            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[#D1A9B9]/20 transition cursor-pointer"
                            aria-label={`${off.title} aanpassen`}
                          >
                            <Edit2 className="w-4 h-4" /> Aanpassen
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteOffering(off.id)}
                            className="p-2 rounded-lg text-[#D08A8A] hover:bg-[var(--surface-2)] transition cursor-pointer"
                            aria-label={`${off.title} verwijderen`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()
          )}

          {/* Offering Modal */}
          {isOfferingModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
              <div className="bg-[var(--surface-1)] border border-[var(--border-subtle)] rounded-3xl max-w-sm w-full p-6 space-y-4 shadow-xl text-[var(--text-primary)]">
                <div className="flex items-center justify-between">
                  <h3 className="font-serif text-lg text-[var(--text-primary)]">
                    {editingOfferingId
                      ? isNl ? 'Dienst of Product Bewerken' : 'Edit Offering'
                      : isNl ? 'Dienst of Product Toevoegen' : 'Add Offering'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setIsOfferingModalOpen(false)}
                    className="p-1 rounded-full text-[var(--text-secondary)] hover:bg-[#D1A9B9]/20 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <form onSubmit={handleSaveOffering} className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                      {isNl ? 'Naam van je dienst of aanbod *' : 'Service or offering name *'}
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      placeholder={isNl ? 'bijv. Lenormand Reading' : 'e.g. Lenormand Reading'}
                      value={offeringTitle}
                      onChange={(e) => setOfferingTitle(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-secondary)]"
                      autoFocus
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                        {isNl ? 'Type' : 'Type'}
                      </label>
                      <select
                        value={offeringType}
                        onChange={(e) => setOfferingType(e.target.value as any)}
                        className="w-full px-2 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-secondary)]"
                      >
                        <option value="service">{isNl ? 'Dienst' : 'Service'}</option>
                        <option value="package">{isNl ? 'Pakket' : 'Package'}</option>
                        <option value="bespoke">{isNl ? 'Maatwerk' : 'Bespoke'}</option>
                        <option value="product">{isNl ? 'Product' : 'Product'}</option>
                        <option value="workshop">{isNl ? 'Workshop' : 'Workshop'}</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                        {isNl ? 'Prijs in € (optioneel)' : 'Price in € (optional)'}
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder={isNl ? 'bijv. 50' : 'e.g. 50'}
                        value={offeringPrice}
                        onChange={(e) => setOfferingPrice(e.target.value === '' ? '' : Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-secondary)]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                      {isNl ? 'Beschrijving' : 'Description'}
                    </label>
                    <textarea
                      rows={3}
                      maxLength={3000}
                      placeholder={isNl ? 'Wat houdt de dienst in? Voor wie is ze bedoeld?' : 'What does this offering include? Who is it for?'}
                      value={offeringDesc}
                      onChange={(e) => setOfferingDesc(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-secondary)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                      {isNl ? 'Wat is inbegrepen? (één item per regel)' : 'What is included? (one item per line)'}
                    </label>
                    <textarea
                      rows={3}
                      maxLength={5000}
                      placeholder={isNl ? 'Bijv. intakegesprek\\nPersoonlijke reading\\nNabespreking' : 'e.g. Intake\\nPersonal reading\\nFollow-up'}
                      value={offeringDeliverables}
                      onChange={(e) => setOfferingDeliverables(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-secondary)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                      {isNl ? 'Status' : 'Status'}
                    </label>
                    <select
                      value={offeringStatus}
                      onChange={(e) => setOfferingStatus(e.target.value as MarilunaOffering['status'])}
                      className="w-full px-3 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-secondary)]"
                    >
                      <option value="draft">{isNl ? 'In ontwikkeling' : 'In development'}</option>
                      <option value="active">{isNl ? 'Actief' : 'Active'}</option>
                      <option value="archived">{isNl ? 'Gearchiveerd' : 'Archived'}</option>
                    </select>
                  </div>
                  {offeringFormError && (
                    <p role="alert" className="text-xs text-[var(--status-danger)]">{offeringFormError}</p>
                  )}
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setIsOfferingModalOpen(false)}
                      className="px-3 py-1.5 rounded-xl text-xs text-[var(--text-secondary)] hover:bg-[#D1A9B9]/20/60 cursor-pointer"
                    >
                      {isNl ? 'Annuleren' : 'Cancel'}
                    </button>
                    <button
                      type="submit"
                      disabled={!offeringTitle.trim()}
                      className="px-4 py-1.5 rounded-xl bg-[var(--text-primary)] text-[var(--surface-1)] text-xs font-medium disabled:opacity-40 cursor-pointer"
                    >
                      {editingOfferingId
                        ? isNl ? 'Wijzigingen opslaan' : 'Save changes'
                        : isNl ? 'Opslaan' : 'Save'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ============================================================ */}
      {/* 9. KLANTEN                                                   */}
      {/* ============================================================ */}

      {/* Sparring Modal */}
      <MarilunaIdeaSparringModal
        isOpen={isSparringOpen}
        onClose={() => setIsSparringOpen(false)}
        idea={sparringIdea}
        contentPlan={contentPlan}
        projects={projects}
        goals={goals}
        compass={compass}
        energy={energy}
        onSaveProject={onSaveProject}
        onSaveIdeaNotes={handleSaveIdeaNotes}
        onSaveSparringMessages={handleSaveSparringMessages}
        onParkIdea={handleParkIdea}
        onConvertToContent={handleStartConvertToContent}
        onConvertToProject={handleStartConvertToProject}
        onConvertToTask={handleStartConvertToTask}
        isNl={isNl}
      />

      {/* Convert to Content Modal */}
      <ConvertToContentModal
        isOpen={!!convertingContentIdea}
        onClose={() => setConvertingContentIdea(null)}
        idea={convertingContentIdea}
        contentPlan={contentPlan}
        projects={projects}
        onConfirm={handleConfirmConvertToContent}
        isNl={isNl}
      />

      {/* Convert to Project Modal */}
      <ConvertToProjectModal
        isOpen={!!convertingProjectIdea}
        onClose={() => setConvertingProjectIdea(null)}
        idea={convertingProjectIdea}
        onConfirm={handleConfirmConvertToProject}
        isNl={isNl}
      />

      {/* Convert to Task Modal */}
      <ConvertToTaskModal
        isOpen={!!convertingTaskIdea}
        onClose={() => setConvertingTaskIdea(null)}
        idea={convertingTaskIdea}
        projects={projects}
        onConfirm={handleConfirmConvertToTask}
        isNl={isNl}
      />
    </div>
  );
};
