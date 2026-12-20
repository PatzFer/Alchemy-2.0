import React, { useState } from 'react';
import {
  Briefcase,
  FileText,
  DollarSign,
  TrendingUp,
  Lightbulb,
  Target,
  Package,
  Users,
  LayoutDashboard,
  Plus,
  CheckCircle2,
  Circle,
  Calendar,
  Sparkles,
  ArrowRight,
  Clock,
  Tag,
  Building,
  AlertCircle,
  Edit2,
  Trash2,
  Search,
  X,
  Layers,
  ChevronRight,
  Mail,
  Instagram,
} from 'lucide-react';
import {
  ContentPlan,
  ContentPost,
  Project,
  Task,
  Idea,
  Goal,
  MarilunaAdminState,
  MarilunaMetricsState,
  MarilunaOffering,
  MarilunaClient,
  Language,
  MarilunaMetric,
  IntegrationsState,
} from '../../types';
import { MarilunaContentSection } from '../mariluna/MarilunaContentSection';
import { MarilunaIdeaSanctuary } from '../mariluna/MarilunaIdeaSanctuary';
import { MarilunaWeekFocusCard } from '../mariluna/MarilunaWeekFocusCard';
import type { CycleHint } from '../MoonRhythmStrip';
import { MarilunaIdeaSparringModal } from '../mariluna/MarilunaIdeaSparringModal';
import { MarilunaProjectsSection } from '../mariluna/MarilunaProjectsSection';
import { MarilunaStrategySection } from '../mariluna/MarilunaStrategySection';
import { MarilunaMetricsSection } from '../mariluna/MarilunaMetricsSection';
import {
  ConvertToContentModal,
  ConvertToProjectModal,
  ConvertToTaskModal,
} from '../mariluna/IdeaConversionModals';
import { MarilunaClientsManager } from '../mariluna/MarilunaClientsManager';
import { getLocalCalendarDateString } from '../../lib/calendarDate';
import { validateOfferingInput } from '../../lib/offeringValidation';
import { filterMarilunaOfferings } from '../../lib/offeringFilters';

export type MarilunaSubTab =
  | 'overview'
  | 'content'
  | 'projects'
  | 'metrics'
  | 'brainstorm'
  | 'strategy'
  | 'offerings'
  | 'clients';

interface MarilunaHubViewProps {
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
  onConvertToProject?: (ideaId: string) => void;
  goals?: Goal[];
  onSaveGoal?: (goal: Partial<Goal>) => void;
  onDeleteGoal?: (goalId: string) => void;
  onToggleMilestone?: (goalId: string, milestoneId: string) => void;
  adminState?: MarilunaAdminState;
  onUpdateAdminState?: (admin: MarilunaAdminState) => void;
  metricsState?: MarilunaMetricsState;
  onUpdateMetricsState?: (metrics: MarilunaMetricsState) => void;
  offerings?: MarilunaOffering[];
  onUpdateOfferings?: (offerings: MarilunaOffering[]) => void;
  clients?: MarilunaClient[];
  onUpdateClients?: (clients: MarilunaClient[]) => void;
  onOpenAssistantWithPrompt: (prompt: string) => void;
  lang?: Language;
  integrations?: IntegrationsState;
}

export const MarilunaHubView: React.FC<MarilunaHubViewProps> = ({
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
  onConvertToProject,
  goals = [],
  onSaveGoal,
  onDeleteGoal,
  onToggleMilestone,
  metricsState = { metrics: [], records: [] } as MarilunaMetricsState,
  onUpdateMetricsState,
  offerings = [],
  onUpdateOfferings,
  clients = [],
  onUpdateClients,
  onOpenAssistantWithPrompt,
  lang = 'nl',
  integrations,
}) => {
  const isNl = lang === 'nl';
  const [activeSubTab, setActiveSubTab] = useState<MarilunaSubTab>(initialSubTab ?? 'overview');

  // Use the browser's local calendar date; ISO/UTC can roll over a day
  // early or late for users outside UTC.
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  // Domain filtered data
  const marilunaTasks = tasks.filter((t) => t.realm === 'mariluna');
  const todayMarilunaTasks = marilunaTasks.filter(
    (t) => t.status !== 'completed' && (!t.dueDate || t.dueDate <= todayStr)
  );
  const marilunaProjects = projects.filter((p) => p.realm === 'mariluna');
  const marilunaIdeas = ideas.filter((i) => i.realm === 'mariluna' && i.status !== 'archived');
  const marilunaGoals = goals.filter((g) => g.realm === 'mariluna');

  const recentMetric =
    metricsState.records && metricsState.records.length > 0
      ? metricsState.records[0]
      : metricsState.metrics && metricsState.metrics.length > 0
      ? metricsState.metrics[metricsState.metrics.length - 1]
      : null;

  const activeProject = marilunaProjects.find((p) => p.status === 'active') || null;
  const currentStrategicGoal =
    marilunaGoals.find((g) => g.status === 'active') || marilunaGoals[0] || null;
  const attentionContent =
    contentPlan.posts.find(
      (p) => p.status === 'draft' || p.status === 'idea' || p.status === 'in_progress'
    ) || null;

  const hasAnyStrategicAttention =
    !!recentMetric ||
    !!activeProject ||
    !!currentStrategicGoal ||
    !!attentionContent;

  // Subsections definition
  // Keep Mariluna intentionally lightweight: idea work first, with only the
  // practical destinations needed to develop an idea.
  const subTabs: { id: MarilunaSubTab; label: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'overview', label: isNl ? 'Overzicht' : 'Overview', icon: LayoutDashboard },
    { id: 'brainstorm', label: isNl ? 'Braindump & Sparring' : 'Brain dump & Sparring', icon: Lightbulb },
    { id: 'projects', label: isNl ? 'Projecten' : 'Projects', icon: Briefcase },
    { id: 'content', label: isNl ? 'Content' : 'Content', icon: FileText },
    { id: 'offerings', label: isNl ? 'Dienstenlijst' : 'Services list', icon: Package }
  ];

  // Content post modal state
  const [isPostModalOpen, setIsPostModalOpen] = useState(false);
  const [postTitle, setPostTitle] = useState('');
  const [postPlatform, setPostPlatform] = useState<ContentPost['platform']>('Instagram');
  const [postPillar, setPostPillar] = useState(contentPlan.pillars[0] || 'Atelier & Craft');
  const [postFormat, setPostFormat] = useState<ContentPost['format']>('Carousel');
  const [postScheduledDate, setPostScheduledDate] = useState('');
  const [postNotes, setPostNotes] = useState('');

  // Brainstorm quick idea state
  const [brainstormTitle, setBrainstormTitle] = useState('');
  const [brainstormContent, setBrainstormContent] = useState('');
  const [brainstormCategory, setBrainstormCategory] = useState('strategy');
  const [brainstormPillar, setBrainstormPillar] = useState('');

  // Project modal state
  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);
  const [newProjectTitle, setNewProjectTitle] = useState('');
  const [newProjectDesc, setNewProjectDesc] = useState('');
  const [newProjectDeadline, setNewProjectDeadline] = useState('');
  const [newProjectPriority, setNewProjectPriority] = useState<'high' | 'normal' | 'low'>('normal');

  // Metrics Modal state
  const [isMetricModalOpen, setIsMetricModalOpen] = useState(false);
  const [metricName, setMetricName] = useState('');
  const [metricValue, setMetricValue] = useState('');
  const [metricUnit, setMetricUnit] = useState('€');
  const [metricPeriod, setMetricPeriod] = useState(new Date().getFullYear().toString());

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
  const handleCreatePost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!postTitle.trim()) return;
    onAddContentPost({
      id: 'cp-' + Date.now(),
      title: postTitle.trim(),
      platform: postPlatform,
      pillar: postPillar,
      format: postFormat,
      scheduledDate: postScheduledDate || undefined,
      notes: postNotes || undefined,
      status: 'idea',
    });
    setPostTitle('');
    setPostNotes('');
    setPostScheduledDate('');
    setIsPostModalOpen(false);
  };

  const handleCreateBrainstormIdea = (e: React.FormEvent) => {
    e.preventDefault();
    if (!brainstormTitle.trim() || !onSaveIdea) return;
    onSaveIdea({
      id: 'i-' + Date.now(),
      title: brainstormTitle.trim(),
      content: brainstormContent.trim() || brainstormTitle.trim(),
      realm: 'mariluna',
      category: brainstormCategory,
      contentPillar: brainstormPillar || undefined,
      status: 'raw',
      createdAt: todayStr,
      lastRevisitedAt: todayStr,
    });
    setBrainstormTitle('');
    setBrainstormContent('');
    setBrainstormPillar('');
  };

  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjectTitle.trim() || !onSaveProject) return;
    onSaveProject({
      id: 'p-' + Date.now(),
      title: newProjectTitle.trim(),
      description: newProjectDesc.trim(),
      realm: 'mariluna',
      deadline: newProjectDeadline || undefined,
      priority: newProjectPriority,
      status: 'active',
      progress: 0,
      taskIds: [],
      ideaIds: [],
    });
    setNewProjectTitle('');
    setNewProjectDesc('');
    setNewProjectDeadline('');
    setIsProjectModalOpen(false);
  };

  const handleSaveMetric = (e: React.FormEvent) => {
    e.preventDefault();
    if (!metricName.trim() || metricValue === '' || !onUpdateMetricsState) return;
    const newM: MarilunaMetric = {
      id: 'm-' + Date.now(),
      name: metricName.trim(),
      value: metricValue.trim(),
      unit: metricUnit.trim(),
      period: metricPeriod.trim(),
    };
    onUpdateMetricsState({
      ...metricsState,
      metrics: [...metricsState.metrics, newM],
    });
    setMetricName('');
    setMetricValue('');
    setIsMetricModalOpen(false);
  };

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
      {/* Editorial Luxury Header for Mariluna */}
      <header className="rounded-3xl border border-[#873F5B] bg-gradient-to-br from-[#59324F] via-[#321F32] to-[#211B27] text-[#F0EBDD] p-6 sm:p-8 shadow-md relative overflow-hidden">
        <div className="absolute -right-16 -top-16 w-64 h-64 rounded-full bg-[#C17D87]/15 blur-2xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="flex items-center gap-2 text-[11px] uppercase tracking-widest text-[#D1A9B9] font-semibold">
              <span>Studio & bedrijf</span>
              <span>•</span>
              <span>{isNl ? 'Zakelijk Domein' : 'Business Domain'}</span>
            </div>
            <h1 className="font-serif text-3xl sm:text-4xl font-normal tracking-tight mt-1">
              Mariluna Atelier
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-2 max-w-xl font-light leading-relaxed">
              {isNl
                ? 'Een rustige creatieve ruimte om ideeën te vangen, ermee te sparren en ze stap voor stap vorm te geven.'
                : 'A calm creative space to capture ideas, explore them and gradually shape them.'}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() =>
                onOpenAssistantWithPrompt(
                  isNl
                    ? 'Wees mijn creatieve Mariluna-sparringpartner. Help me een ruwe gedachte onderzoeken, verbanden leggen met eerdere ideeën, vragen stellen en er samen structuur in brengen. Forceer geen zakelijke strategie; begin bij wat ik vertel.'
                    : 'Be my creative Mariluna thinking partner. Help explore a raw thought, connect it to earlier ideas, ask useful questions and organize it together. Do not force business strategy; start with what I share.'
                )
              }
              className="flex items-center gap-2 px-4 py-2 rounded-full border border-[var(--accent-secondary)] bg-[var(--accent-secondary)]/15 text-[var(--surface-1)] text-xs font-medium hover:bg-[var(--accent-secondary)]/25 transition cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent-secondary)]" />
              <span>{isNl ? 'Sparren met Jarvis' : 'Think with Jarvis'}</span>
            </button>
          </div>
        </div>

        {/* Clean Scrollable Secondary Sub-Navigation */}
        <nav
          className="relative z-10 mt-6 pt-5 border-t border-[#873F5B]/50 flex items-center gap-2 overflow-x-auto no-scrollbar text-xs pr-8 [mask-image:linear-gradient(to_right,black_85%,transparent)] sm:[mask-image:none] sm:pr-0"
          aria-label="Mariluna Subsections"
        >
          {subTabs.map((tab) => {
            const isActive = activeSubTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSubTab(tab.id)}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-full transition cursor-pointer shrink-0 font-medium ${
                  isActive
                    ? 'bg-[var(--surface-1)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--surface-1)] hover:bg-[#342F2A]'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-[var(--accent-secondary)]' : 'text-[var(--text-muted)]'}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </header>

      {/* ============================================================ */}
      {/* 1. OVERZICHT (Business Command Center)                        */}
      {/* ============================================================ */}
      {activeSubTab === 'overview' && (
        <div className="space-y-6">
          {/* Top Business Pulse Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div
              onClick={() => setActiveSubTab('projects')}
              className="p-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] hover:border-[var(--accent-secondary)] transition cursor-pointer space-y-1 shadow-xs"
            >
              <div className="flex items-center justify-between text-[10px] text-[var(--accent-secondary)] font-medium uppercase tracking-wider">
                <span>{isNl ? 'Projecten' : 'Projects'}</span>
                <Briefcase className="w-3.5 h-3.5" />
              </div>
              <div className="font-serif text-lg text-[var(--text-primary)]">
                {marilunaProjects.filter((p) => p.status === 'active').length} {isNl ? 'actief' : 'active'}
              </div>
              <p className="text-[10px] text-[var(--text-secondary)]">
                {marilunaProjects.length === 0
                  ? isNl ? 'Nog geen projecten' : 'No projects'
                  : `${marilunaProjects.length} ${isNl ? 'in totaal' : 'total'}`}
              </p>
            </div>

            <div
              onClick={() => setActiveSubTab('content')}
              className="p-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] hover:border-[var(--accent-secondary)] transition cursor-pointer space-y-1 shadow-xs"
            >
              <div className="flex items-center justify-between text-[10px] text-[var(--accent-secondary)] font-medium uppercase tracking-wider">
                <span>{isNl ? 'Content' : 'Content'}</span>
                <FileText className="w-3.5 h-3.5" />
              </div>
              <div className="font-serif text-lg text-[var(--text-primary)]">
                {contentPlan.posts.length} {isNl ? 'posts' : 'posts'}
              </div>
              <p className="text-[10px] text-[var(--text-secondary)]">
                {contentPlan.posts.filter((p) => p.status === 'ready').length} {isNl ? 'klaar voor publicatie' : 'ready to publish'}
              </p>
            </div>

            {/* Metrics stay hidden while Mariluna is starting up; the brain dump matters more now. */}
            <div
              onClick={() => setActiveSubTab('brainstorm')}
              className="p-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] hover:border-[var(--accent-secondary)] transition cursor-pointer space-y-1 shadow-xs"
            >
              <div className="flex items-center justify-between text-[10px] text-[var(--accent-secondary)] font-medium uppercase tracking-wider">
                <span>{isNl ? 'Braindump' : 'Brain dump'}</span>
                <Lightbulb className="w-3.5 h-3.5" />
              </div>
              <div className="font-serif text-lg text-[var(--text-primary)]">
                {marilunaIdeas.length} {isNl ? (marilunaIdeas.length === 1 ? 'idee' : 'ideeën') : 'ideas'}
              </div>
              <p className="text-[10px] text-[var(--text-secondary)] truncate">
                {isNl ? 'Vang een gedachte of spar verder' : 'Capture a thought or keep sparring'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onOpenAssistantWithPrompt(isNl
                ? 'Bekijk mijn openstaande Mariluna-taken en help me bepalen wat vandaag de belangrijkste eerstvolgende actie is. Gebruik alleen de gegevens uit mijn Mariluna-werkruimte.'
                : 'Review my open Mariluna tasks and help me identify the most important next action for today. Use only data from my Mariluna workspace.')}
              className="text-left p-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] hover:border-[var(--accent-secondary)] transition cursor-pointer space-y-1 shadow-xs"
            >
              <div className="flex items-center justify-between text-[10px] text-[var(--accent-secondary)] font-medium uppercase tracking-wider">
                <span>{isNl ? 'Open acties' : 'Open actions'}</span>
                <CheckCircle2 className="w-3.5 h-3.5" />
              </div>
              <div className="font-serif text-lg text-[var(--text-primary)]">
                {todayMarilunaTasks.length} {isNl ? 'open' : 'open'}
              </div>
              <p className="text-[10px] text-[var(--text-secondary)]">
                {isNl ? 'Laat Jarvis prioriteren' : 'Ask Jarvis to prioritize'}
              </p>
            </button>
          </div>

          <MarilunaWeekFocusCard ideas={ideas} onSaveIdea={onSaveIdea} onAskJarvis={onOpenAssistantWithPrompt} />

          {/* Business Attention Horizon (Only showing items that actually exist) */}
          {hasAnyStrategicAttention && (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4 sm:p-5 space-y-3 shadow-xs">
              <div className="flex items-center justify-between pb-2 border-b border-[var(--border-subtle)]">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[var(--accent-secondary)]" />
                  <h3 className="font-serif text-base text-[var(--text-primary)] font-medium">
                    {isNl ? 'Belangrijke Zakelijke Aandachtspunten' : 'Key Business Focus Items'}
                  </h3>
                </div>
                <span className="text-[10px] text-[var(--accent-secondary)] uppercase tracking-wider font-semibold">
                  {isNl ? 'Horizon' : 'Horizon'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {/* 1. Recent Business Figure */}
                {recentMetric && (
                  <div
                    onClick={() => setActiveSubTab('metrics')}
                    className="p-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border-subtle)] hover:border-[var(--accent-secondary)] transition cursor-pointer space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[9px] uppercase font-semibold tracking-wider text-[var(--accent-secondary)]">
                        {isNl ? 'Recent Cijfer' : 'Recent Metric'}
                      </span>
                      <span className="text-[10px] text-[var(--text-secondary)]">{recentMetric.period}</span>
                    </div>
                    <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                      {recentMetric.name}:{' '}
                      {recentMetric.unit === '€'
                        ? `€${Number(recentMetric.value).toLocaleString('nl-NL')}`
                        : `${recentMetric.value} ${recentMetric.unit || ''}`}
                    </div>
                  </div>
                )}

                {/* 2. Active Project */}
                {activeProject && (
                  <div
                    onClick={() => setActiveSubTab('projects')}
                    className="p-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border-subtle)] hover:border-[var(--accent-secondary)] transition cursor-pointer space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[9px] uppercase font-semibold tracking-wider text-[var(--accent-secondary)]">
                        {isNl ? 'Lopend Project' : 'Active Project'}
                      </span>
                      {activeProject.deadline && (
                        <span className="text-[10px] font-mono text-[var(--text-secondary)]">{activeProject.deadline}</span>
                      )}
                    </div>
                    <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                      {activeProject.title}
                    </div>
                  </div>
                )}

                {/* 3. Current Strategic Goal */}
                {currentStrategicGoal && (
                  <div
                    onClick={() => setActiveSubTab('strategy')}
                    className="p-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border-subtle)] hover:border-[var(--accent-secondary)] transition cursor-pointer space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[9px] uppercase font-semibold tracking-wider text-[var(--accent-secondary)]">
                        {isNl ? 'Strategisch Doel' : 'Strategic Goal'}
                      </span>
                      <span className="text-[10px] capitalize text-[var(--text-secondary)]">{currentStrategicGoal.timeHorizon}</span>
                    </div>
                    <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                      {currentStrategicGoal.title}
                    </div>
                  </div>
                )}

                {/* 4. Content Needing Attention */}
                {attentionContent && (
                  <div
                    onClick={() => setActiveSubTab('content')}
                    className="p-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border-subtle)] hover:border-[var(--accent-secondary)] transition cursor-pointer space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[9px] uppercase font-semibold tracking-wider text-[var(--accent-secondary)]">
                        {isNl ? 'Content Aandacht' : 'Content Focus'}
                      </span>
                      <span className="text-[10px] text-[var(--text-secondary)] capitalize">{attentionContent.status}</span>
                    </div>
                    <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                      {attentionContent.title}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Two Columns: Today's Mariluna Tasks & Upcoming Deadlines */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Today's Relevant Mariluna Tasks */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-[var(--border-subtle)]">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[var(--accent-secondary)]" />
                  <h3 className="font-serif text-base text-[var(--text-primary)] font-medium">
                    {isNl ? 'Mariluna Taken voor Vandaag' : "Today's Mariluna Tasks"}
                  </h3>
                </div>
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#D1A9B9] text-[#321F32] font-medium">
                  {todayMarilunaTasks.length}
                </span>
              </div>

              {todayMarilunaTasks.length === 0 ? (
                <div className="py-8 text-center text-xs text-[var(--text-muted)] italic">
                  {isNl ? 'Nog geen Mariluna taken gepland voor vandaag.' : 'No business tasks for today.'}
                </div>
              ) : (
                <div className="space-y-2">
                  {todayMarilunaTasks.map((task) => (
                    <div
                      key={task.id}
                      className="p-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border-subtle)] flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <button
                          type="button"
                          onClick={() => onToggleTask && onToggleTask(task.id)}
                          className="text-[#B2A796] hover:text-[var(--text-primary)] shrink-0"
                        >
                          <Circle className="w-4 h-4" />
                        </button>
                        <span className="truncate text-[var(--text-primary)] font-medium">{task.title}</span>
                      </div>
                      {task.priority === 'high' && (
                        <span className="text-[10px] text-[#A64A38] bg-[var(--surface-2)] px-2 py-0.5 rounded-md shrink-0">
                          {isNl ? 'Hoog' : 'High'}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Upcoming Deadlines & Commitments */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-[var(--border-subtle)]">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[var(--accent-secondary)]" />
                  <h3 className="font-serif text-base text-[var(--text-primary)] font-medium">
                    {isNl ? 'Aankomende Projectdeadlines' : 'Upcoming Project Deadlines'}
                  </h3>
                </div>
              </div>

              {marilunaProjects.filter((p) => p.deadline).length === 0 ? (
                <div className="py-8 text-center text-xs text-[var(--text-muted)] italic">
                  {isNl ? 'Geen aankomende zakelijke projectdeadlines.' : 'No upcoming project deadlines.'}
                </div>
              ) : (
                <div className="space-y-2">
                  {marilunaProjects
                    .filter((p) => p.deadline)
                    .map((p) => (
                      <div
                        key={p.id}
                        className="p-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border-subtle)] flex items-center justify-between text-xs"
                      >
                        <span className="font-medium text-[var(--text-primary)]">{p.title}</span>
                        <span className="text-[10px] font-mono text-[var(--accent-secondary)] bg-[var(--surface-2)] px-2 py-0.5 rounded-md">
                          {p.deadline}
                        </span>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>

          {/* Ideas Waiting for Attention */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-[var(--border-subtle)]">
              <div className="flex items-center gap-2">
                <Lightbulb className="w-4 h-4 text-[var(--accent-secondary)]" />
                <h3 className="font-serif text-base text-[var(--text-primary)] font-medium">
                  {isNl ? 'Ideeën Wachtend op Aandacht' : 'Ideas Awaiting Sparring'}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#D1A9B9] text-[#321F32] font-medium">
                  {marilunaIdeas.length}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveSubTab('brainstorm')}
                  className="text-xs text-[var(--accent-secondary)] hover:text-[var(--text-primary)] font-medium flex items-center gap-0.5 ml-1 transition"
                >
                  <span>{isNl ? 'Open braindump' : 'Open braindump'}</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>

            {marilunaIdeas.length === 0 ? (
              <div className="py-6 text-center text-xs text-[var(--text-muted)] italic">
                {isNl ? 'Geen openstaande zakelijke ideeën.' : 'No raw business ideas pending.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {marilunaIdeas.slice(0, 4).map((idea) => (
                  <div
                    key={idea.id}
                    className="p-3.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border-subtle)] space-y-2 text-xs shadow-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-medium text-[var(--text-primary)] truncate">{idea.title}</div>
                      {idea.contentPillar && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded-md bg-[var(--surface-2)] text-[var(--accent-secondary)] font-medium shrink-0">
                          {idea.contentPillar}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2">{idea.content}</p>
                    <div className="flex items-center justify-between pt-1">
                      <button
                        type="button"
                        onClick={() => handleSparringOpen(idea)}
                        className="text-[11px] text-[var(--accent-secondary)] hover:text-[var(--text-primary)] font-medium flex items-center gap-1 cursor-pointer transition"
                      >
                        <Sparkles className="w-3 h-3 text-[var(--accent-secondary)]" />
                        <span>{idea.sparringMessages && idea.sparringMessages.length > 1 ? (isNl ? 'Hervat sparring' : 'Resume sparring') : (isNl ? 'Spar met Jarvis' : 'Think with Jarvis')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveSubTab('brainstorm')}
                        className="text-[10px] text-[#A69B8D] hover:text-[var(--text-primary)] transition"
                      >
                        {isNl ? 'Details →' : 'Details →'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* 2. CONTENT (Editorial Planner & Strategy)                     */}
      {/* ============================================================ */}
      {activeSubTab === 'content' && (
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
      )}

      {/* ============================================================ */}
      {/* 3. PROJECTEN                                                 */}
      {/* ============================================================ */}
      {activeSubTab === 'projects' && (
        <MarilunaProjectsSection
          projects={projects}
          tasks={tasks}
          goals={goals}
          ideas={ideas}
          contentPosts={contentPlan.posts}
          onSaveProject={onSaveProject || (() => {})}
          onDeleteProject={onDeleteProject}
          onSaveTask={onSaveTask || (() => {})}
          onToggleTask={onToggleTask || (() => {})}
          onAddContentPost={onAddContentPost}
          onOpenAssistantWithPrompt={onOpenAssistantWithPrompt}
          isNl={isNl}
        />
      )}

      {/* ============================================================ */}
      {/* 5. CIJFERS (Business Figures, Metrics & Trends)              */}
      {/* ============================================================ */}
      {activeSubTab === 'metrics' && (
        <MarilunaMetricsSection
          metricsState={metricsState}
          onUpdateMetricsState={onUpdateMetricsState}
          projects={marilunaProjects}
          goals={marilunaGoals}
          onOpenAssistantWithPrompt={onOpenAssistantWithPrompt}
          isNl={isNl}
        />
      )}

      {/* ============================================================ */}
      {/* 6. BRAINSTORM & SPARRING (Idea Sanctuary)                    */}
      {/* ============================================================ */}
      {activeSubTab === 'brainstorm' && (
        <MarilunaIdeaSanctuary
          ideas={ideas}
          contentPlan={contentPlan}
          projects={projects}
          tasks={tasks}
          onSaveIdea={onSaveIdea || (() => {})}
          onArchiveIdea={onArchiveIdea}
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
      )}

      {/* ============================================================ */}
      {/* 7. DOELEN & STRATEGIE                                        */}
      {/* ============================================================ */}
      {activeSubTab === 'strategy' && (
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
          onSelectProject={(projId) => setActiveSubTab('projects')}
          isNl={isNl}
        />
      )}

      {/* ============================================================ */}
      {/* 8. PRODUCTEN & DIENSTEN                                      */}
      {/* ============================================================ */}
      {activeSubTab === 'offerings' && (
        <div className="space-y-5">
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
              <span>{isNl ? 'Aanbod Toevoegen' : 'Add Offering'}</span>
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
                      className="group relative rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4 space-y-2 shadow-xs flex flex-col justify-between hover:border-[var(--accent-secondary)] transition"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="font-serif text-base font-medium text-[var(--text-primary)] line-clamp-1">{off.title}</h4>
                          <span className="text-[10px] uppercase font-semibold px-2 py-0.5 rounded-md bg-[var(--surface-1)] text-[var(--text-secondary)] border border-[var(--border-subtle)] shrink-0">
                            {off.type}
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
                      </div>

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
                        <div className="flex items-center gap-1 opacity-90 sm:opacity-0 group-hover:opacity-100 transition">
                          <button
                            type="button"
                            onClick={() => handleOpenEditOffering(off)}
                            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[#D1A9B9]/20 transition cursor-pointer"
                            title={isNl ? 'Bewerken' : 'Edit'}
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteOffering(off.id)}
                            className="p-1.5 rounded-lg text-[#A05252] hover:bg-[var(--surface-2)] transition cursor-pointer"
                            title={isNl ? 'Verwijderen' : 'Delete'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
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
      {activeSubTab === 'clients' && (
        <MarilunaClientsManager
          clients={clients}
          onUpdateClients={onUpdateClients || (() => {})}
          offerings={offerings}
          integrations={integrations}
          isNl={isNl}
        />
      )}

      {/* Sparring Modal */}
      <MarilunaIdeaSparringModal
        isOpen={isSparringOpen}
        onClose={() => setIsSparringOpen(false)}
        idea={sparringIdea}
        contentPlan={contentPlan}
        projects={projects}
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
