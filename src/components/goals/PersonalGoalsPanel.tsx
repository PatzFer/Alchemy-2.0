import React, { useState } from 'react';
import { Plus, CheckCircle2, Circle, Pencil, Trash2, Trophy, RotateCcw, X, ArrowRight, ArrowLeft, Zap } from 'lucide-react';
import type { Goal, GoalAutoTrack, Milestone } from '../../types';
import { formatDateNl } from '../../lib/styleGuide';
import { goalStatus, latestWeight, monthKey, nextMonth, splitSteps, type GoalTrackData } from '../../lib/goalTracking';

interface Props {
  goals: Goal[];
  onSave: (goal: Partial<Goal>) => void;
  onDelete?: (goalId: string) => void;
  onToggleMilestone?: (goalId: string, milestoneId: string) => void;
  /** Gegevens die Alchemy zelf heeft: weegschaal, beweging, stappen. */
  track: GoalTrackData;
}

type TrackKind = 'none' | GoalAutoTrack['kind'];

interface Draft {
  id?: string;
  title: string;
  description: string;
  targetDate: string;
  track: TrackKind;
  target: string;
}

const TRACK_OPTIONS: { id: TrackKind; label: string; unit: string; placeholder: string; hint: string }[] = [
  { id: 'none', label: 'Zelf afvinken', unit: '', placeholder: '', hint: 'Je volgt het met je eigen stappen.' },
  { id: 'weight', label: 'Gewicht', unit: 'kg', placeholder: 'bv. 68', hint: 'Volgt vanzelf via je weegschaal.' },
  { id: 'movement', label: 'Bewegen', unit: 'keer per week', placeholder: 'bv. 3', hint: 'Telt je trainingen en wandelingen van deze week.' },
  { id: 'steps', label: 'Stappen', unit: 'stappen per dag', placeholder: 'bv. 8000', hint: 'Via Health Connect op je gsm.' },
];

const isDone = (g: Goal) => g.status === 'achieved' || g.status === 'completed';
const input = 'w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]';
const MONTHS = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
const monthName = (key: string) => MONTHS[Number(key.slice(5, 7)) - 1] || key;

/** Privé-doelen op één plek: groot doel → stappen per maand → je week (via de zondag-terugblik). */
export const PersonalGoalsPanel: React.FC<Props> = ({ goals, onSave, onDelete, onToggleMilestone, track }) => {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [stepText, setStepText] = useState<Record<string, string>>({});
  const [stepLater, setStepLater] = useState<Record<string, boolean>>({});
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [showDone, setShowDone] = useState(false);
  const active = goals.filter((g) => !isDone(g) && g.status !== 'archived');
  const done = goals.filter(isDone);
  const thisMonth = monthKey(track.today);
  const laterMonth = nextMonth(track.today);

  const draftTarget = draft ? Number(draft.target.replace(',', '.')) : NaN;
  const draftValid = !!draft && !!draft.title.trim() && (draft.track === 'none' || (Number.isFinite(draftTarget) && draftTarget > 0));

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft || !draftValid) return;
    const existing = draft.id ? goals.find((g) => g.id === draft.id) : undefined;
    let autoTrack: GoalAutoTrack | undefined;
    if (draft.track !== 'none') {
      autoTrack = { kind: draft.track, target: draftTarget };
      if (draft.track === 'weight') {
        // Beginpunt: blijft staan als het doel al gewicht volgde, anders je laatste weging.
        autoTrack.start = existing?.autoTrack?.kind === 'weight' && existing.autoTrack.start !== undefined
          ? existing.autoTrack.start
          : latestWeight(track.progressLogs);
      }
    }
    const fields = { title: draft.title.trim(), description: draft.description.trim(), targetDate: draft.targetDate || undefined, autoTrack };
    if (draft.id) {
      onSave({ id: draft.id, ...fields });
    } else {
      onSave({
        id: `g-${Date.now()}`,
        ...fields,
        realm: 'personal',
        timeframe: 'quarter',
        status: 'active',
        progress: 0,
        milestones: [],
        connectedTaskIds: [],
        connectedProjectIds: [],
        createdAt: new Date().toISOString(),
      });
    }
    setDraft(null);
  };

  const stepsProgress = (milestones: Milestone[]) =>
    milestones.length ? Math.round((milestones.filter((m) => m.completed).length / milestones.length) * 100) : 0;

  const addStep = (goal: Goal) => {
    const title = (stepText[goal.id] || '').trim();
    if (!title) return;
    const step: Milestone = { id: `m-${Date.now()}`, title, completed: false, month: stepLater[goal.id] ? laterMonth : thisMonth };
    const milestones = [...(goal.milestones || []), step];
    onSave({ id: goal.id, milestones, progress: stepsProgress(milestones) });
    setStepText((s) => ({ ...s, [goal.id]: '' }));
  };

  const removeStep = (goal: Goal, stepId: string) => {
    const milestones = (goal.milestones || []).filter((m) => m.id !== stepId);
    onSave({ id: goal.id, milestones, progress: stepsProgress(milestones) });
  };

  const moveStep = (goal: Goal, stepId: string, month: string) => {
    onSave({ id: goal.id, milestones: (goal.milestones || []).map((m) => (m.id === stepId ? { ...m, month } : m)) });
  };

  const openEdit = (goal: Goal) => setDraft({
    id: goal.id,
    title: goal.title,
    description: goal.description || '',
    targetDate: goal.targetDate || '',
    track: goal.autoTrack?.kind || 'none',
    target: goal.autoTrack ? String(goal.autoTrack.target).replace('.', ',') : '',
  });

  const stepRow = (goal: Goal, m: Milestone, later: boolean) => (
    <div key={m.id} className="flex items-center gap-2 text-sm">
      <button type="button" aria-label={m.completed ? `Niet gedaan: ${m.title}` : `Gedaan: ${m.title}`} onClick={() => onToggleMilestone?.(goal.id, m.id)} className="shrink-0 p-0.5 text-[var(--accent-secondary)]">
        {m.completed ? <CheckCircle2 className="h-4 w-4 text-emerald-300" /> : <Circle className="h-4 w-4" />}
      </button>
      <span className={`flex-1 ${m.completed ? 'text-[var(--text-muted)] line-through' : later ? 'text-[var(--text-secondary)]' : 'text-[var(--text-primary)]'}`}>{m.title}</span>
      {!m.completed && (
        later
          ? <button type="button" aria-label={`Naar deze maand: ${m.title}`} title="Naar deze maand" onClick={() => moveStep(goal, m.id, thisMonth)} className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"><ArrowLeft className="h-3.5 w-3.5" /></button>
          : <button type="button" aria-label={`Naar later: ${m.title}`} title="Naar later" onClick={() => moveStep(goal, m.id, laterMonth)} className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"><ArrowRight className="h-3.5 w-3.5" /></button>
      )}
      <button type="button" aria-label={`Stap weg: ${m.title}`} onClick={() => removeStep(goal, m.id)} className="p-1 text-[var(--text-muted)] hover:text-rose-300"><X className="h-3.5 w-3.5" /></button>
    </div>
  );

  const card = (goal: Goal) => {
    const status = goalStatus(goal, track);
    const { now, later } = splitSteps(goal.milestones, track.today);
    const percent = isDone(goal) ? 100 : status.percent;
    return (
      <div key={goal.id} data-goal={goal.title} className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h4 className={`font-serif text-lg ${isDone(goal) ? 'text-[var(--text-secondary)]' : 'text-[var(--text-primary)]'}`}>{goal.title}</h4>
            {goal.targetDate && <p className="text-[11px] text-[var(--accent-secondary)]">Tegen {formatDateNl(goal.targetDate)}</p>}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button type="button" aria-label={`Aanpassen: ${goal.title}`} onClick={() => openEdit(goal)}
              className="rounded-full p-2 text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)]"><Pencil className="h-4 w-4" /></button>
            {onDelete && <button type="button" aria-label={`Verwijderen: ${goal.title}`} onClick={() => setConfirmDelete(goal.id)}
              className="rounded-full p-2 text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-rose-300"><Trash2 className="h-4 w-4" /></button>}
          </div>
        </div>
        {goal.description && <p className="text-sm text-[var(--text-secondary)]">{goal.description}</p>}

        <div data-goal-progress={goal.id}>
          <div className="mb-1 flex items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
            <span className="flex items-center gap-1">
              {status.auto && <Zap className="h-3 w-3 text-[var(--accent-secondary)]" aria-label="Volgt vanzelf" />}
              {isDone(goal) ? 'Behaald' : status.line}
            </span>
            <span className="font-medium text-[var(--text-primary)]">{percent}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-[var(--surface-2)]" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={`${goal.title}: ${percent}%`}>
            <div className="h-full rounded-full bg-[var(--accent-secondary)] transition-all duration-500" style={{ width: `${percent}%` }} />
          </div>
        </div>

        {confirmDelete === goal.id && (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--surface-2)] px-3 py-2 text-sm">
            <span className="text-[var(--text-primary)]">Dit doel echt weg?</span>
            <span className="flex gap-2">
              <button type="button" onClick={() => setConfirmDelete(null)} className="rounded-full px-3 py-1 text-xs text-[var(--text-secondary)]">Nee</button>
              <button type="button" onClick={() => { onDelete?.(goal.id); setConfirmDelete(null); }} className="rounded-full bg-rose-800 px-3 py-1 text-xs text-white">Ja, weg</button>
            </span>
          </div>
        )}

        {!isDone(goal) && (
          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
            <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">Deze maand · {monthName(thisMonth)}</p>
            {now.length === 0 && <p className="text-xs text-[var(--text-muted)]">Nog niks gepland voor deze maand.</p>}
            {now.map((m) => stepRow(goal, m, false))}
            {later.length > 0 && (
              <>
                <p className="pt-1 text-[11px] uppercase tracking-wider text-[var(--text-muted)]">Later</p>
                {later.map((m) => stepRow(goal, m, true))}
              </>
            )}
            <form onSubmit={(e) => { e.preventDefault(); addStep(goal); }} className="space-y-1.5 pt-1">
              <div className="flex gap-2">
                <input value={stepText[goal.id] || ''} onChange={(e) => setStepText((s) => ({ ...s, [goal.id]: e.target.value }))}
                  aria-label={`Nieuwe stap voor ${goal.title}`}
                  placeholder={(goal.milestones || []).length ? 'Nog een stap…' : 'Eerste kleine stap, bv. "3 outfits uitproberen"'} className={`${input} py-1.5 text-xs`} />
                <button type="submit" aria-label="Stap toevoegen" className="shrink-0 rounded-xl bg-[var(--surface-2)] px-3 text-[var(--text-primary)] hover:bg-[var(--accent-primary)]"><Plus className="h-4 w-4" /></button>
              </div>
              <div className="flex gap-1.5 text-[11px]">
                {[false, true].map((isLater) => (
                  <button key={String(isLater)} type="button" onClick={() => setStepLater((s) => ({ ...s, [goal.id]: isLater }))}
                    aria-pressed={!!stepLater[goal.id] === isLater}
                    className={`rounded-full px-2.5 py-1 ${!!stepLater[goal.id] === isLater ? 'bg-[var(--surface-2)] text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'}`}>
                    {isLater ? 'Voor later' : 'Deze maand'}
                  </button>
                ))}
              </div>
            </form>
          </div>
        )}

        <div className="flex justify-end">
          {isDone(goal)
            ? <button type="button" onClick={() => onSave({ id: goal.id, status: 'active' })} className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"><RotateCcw className="h-3.5 w-3.5" /> Terug actief</button>
            : <button type="button" onClick={() => onSave({ id: goal.id, status: 'achieved', progress: 100 })} className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] px-3 py-1.5 text-xs text-[var(--text-primary)] hover:bg-[var(--surface-2)]"><Trophy className="h-3.5 w-3.5 text-[var(--accent-secondary)]" /> Behaald</button>}
        </div>
      </div>
    );
  };

  const option = draft ? TRACK_OPTIONS.find((o) => o.id === draft.track)! : TRACK_OPTIONS[0];
  const lastKg = latestWeight(track.progressLogs);

  return (
    <div className="space-y-5" id="goals-panel">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-xl text-[var(--text-primary)]">Je doelen</h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">Alles op één plek. Een paar grote doelen, kleine stappen per maand. Op zondag kies je wat je deze week doet.</p>
        </div>
        <button type="button" onClick={() => setDraft({ title: '', description: '', targetDate: '', track: 'none', target: '' })}
          className="flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--text-primary)] px-3.5 py-1.5 text-xs font-medium text-[var(--surface-1)]">
          <Plus className="h-3.5 w-3.5" /> Nieuw doel
        </button>
      </div>

      {active.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] p-8 text-center">
          <p className="text-sm text-[var(--text-secondary)]">Nog geen doelen. Eén is genoeg om te starten.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">{active.map(card)}</div>
      )}

      {done.length > 0 && (
        <div className="space-y-3">
          <button type="button" onClick={() => setShowDone((v) => !v)} className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
            {showDone ? 'Verberg behaalde doelen' : `Behaald (${done.length}) 🎉`}
          </button>
          {showDone && <div className="grid grid-cols-1 gap-4 md:grid-cols-2">{done.map(card)}</div>}
        </div>
      )}

      {draft && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs" onClick={() => setDraft(null)}>
          <div role="dialog" aria-label={draft.id ? 'Doel aanpassen' : 'Nieuw doel'} className="max-h-[90vh] w-full max-w-sm space-y-4 overflow-y-auto rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-6 text-[var(--text-primary)] shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-serif text-lg">{draft.id ? 'Doel aanpassen' : 'Nieuw doel'}</h3>
            <form onSubmit={save} className="space-y-3">
              <input autoFocus value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="Wat wil je? Bv. 'Me goed voelen in mijn kleren'" className={input} />
              <textarea value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} rows={2} placeholder="Waarom is dit belangrijk voor je? (mag leeg)" className={input} />
              <div className="space-y-1.5">
                <p className="text-xs text-[var(--text-secondary)]">Hoe volgen we het?</p>
                <div className="flex flex-wrap gap-1.5">
                  {TRACK_OPTIONS.map((o) => (
                    <button key={o.id} type="button" onClick={() => setDraft({ ...draft, track: o.id })} aria-pressed={draft.track === o.id}
                      className={`rounded-full border px-3 py-1 text-xs ${draft.track === o.id ? 'border-[var(--accent-secondary)] bg-[var(--surface-2)] text-[var(--text-primary)]' : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'}`}>
                      {o.label}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-[var(--text-secondary)]">{option.hint}</p>
                {draft.track !== 'none' && (
                  <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                    Doel:
                    <input value={draft.target} onChange={(e) => setDraft({ ...draft, target: e.target.value })} inputMode="decimal" placeholder={option.placeholder} aria-label={`Doel in ${option.unit}`} className={`${input} w-24 py-1.5`} />
                    {option.unit}
                  </label>
                )}
                {draft.track === 'weight' && !draft.id && (
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    {lastKg !== undefined ? `We starten van je laatste weging: ${String(lastKg).replace('.', ',')} kg.` : 'Nog geen weging: we starten bij je eerste.'}
                  </p>
                )}
              </div>
              <label className="block text-xs text-[var(--text-secondary)]">
                Tegen wanneer? (mag leeg)
                <input type="date" value={draft.targetDate} onChange={(e) => setDraft({ ...draft, targetDate: e.target.value })} className={`${input} mt-1`} />
              </label>
              <div className="flex justify-end gap-2 pt-1">
                <button type="button" onClick={() => setDraft(null)} className="rounded-xl px-3 py-1.5 text-xs text-[var(--text-secondary)]">Annuleren</button>
                <button type="submit" disabled={!draftValid} className="rounded-xl bg-[var(--accent-primary)] px-4 py-1.5 text-xs font-medium text-white disabled:opacity-40">Opslaan</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
