import React, { useState } from 'react';
import { Plus, CheckCircle2, Circle, Pencil, Trash2, Trophy, RotateCcw, X } from 'lucide-react';
import type { Goal, Milestone } from '../../types';
import { formatDateNl } from '../../lib/styleGuide';

interface Props {
  goals: Goal[];
  onSave: (goal: Partial<Goal>) => void;
  onDelete?: (goalId: string) => void;
  onToggleMilestone?: (goalId: string, milestoneId: string) => void;
}

interface Draft {
  id?: string;
  title: string;
  description: string;
  targetDate: string;
}

const isDone = (g: Goal) => g.status === 'achieved' || g.status === 'completed';
const input = 'w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]';

/** Persoonlijke doelen: aanmaken, aanpassen, kleine stappen, behaald of weg. */
export const PersonalGoalsPanel: React.FC<Props> = ({ goals, onSave, onDelete, onToggleMilestone }) => {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [stepText, setStepText] = useState<Record<string, string>>({});
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [showDone, setShowDone] = useState(false);
  const active = goals.filter((g) => !isDone(g) && g.status !== 'archived');
  const done = goals.filter(isDone);

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft || !draft.title.trim()) return;
    if (draft.id) {
      onSave({ id: draft.id, title: draft.title.trim(), description: draft.description.trim(), targetDate: draft.targetDate || undefined });
    } else {
      onSave({
        id: `g-${Date.now()}`,
        title: draft.title.trim(),
        description: draft.description.trim(),
        realm: 'personal',
        timeframe: 'quarter',
        targetDate: draft.targetDate || undefined,
        status: 'active',
        progress: 0,
        milestones: [],
      });
    }
    setDraft(null);
  };

  const addStep = (goal: Goal) => {
    const title = (stepText[goal.id] || '').trim();
    if (!title) return;
    const step: Milestone = { id: `m-${Date.now()}`, title, completed: false };
    const milestones = [...(goal.milestones || []), step];
    const progress = Math.round((milestones.filter((m) => m.completed).length / milestones.length) * 100);
    onSave({ id: goal.id, milestones, progress });
    setStepText((s) => ({ ...s, [goal.id]: '' }));
  };

  const removeStep = (goal: Goal, stepId: string) => {
    const milestones = (goal.milestones || []).filter((m) => m.id !== stepId);
    const progress = milestones.length ? Math.round((milestones.filter((m) => m.completed).length / milestones.length) * 100) : 0;
    onSave({ id: goal.id, milestones, progress });
  };

  const card = (goal: Goal) => {
    const steps = goal.milestones || [];
    const doneSteps = steps.filter((m) => m.completed).length;
    return (
      <div key={goal.id} data-goal={goal.title} className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h4 className={`font-serif text-lg ${isDone(goal) ? 'text-[var(--text-secondary)]' : 'text-[var(--text-primary)]'}`}>{goal.title}</h4>
            {goal.targetDate && <p className="text-[11px] text-[var(--accent-secondary)]">Tegen {formatDateNl(goal.targetDate)}</p>}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button type="button" aria-label={`Aanpassen: ${goal.title}`} onClick={() => setDraft({ id: goal.id, title: goal.title, description: goal.description || '', targetDate: goal.targetDate || '' })}
              className="rounded-full p-2 text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)]"><Pencil className="h-4 w-4" /></button>
            {onDelete && <button type="button" aria-label={`Verwijderen: ${goal.title}`} onClick={() => setConfirmDelete(goal.id)}
              className="rounded-full p-2 text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-rose-300"><Trash2 className="h-4 w-4" /></button>}
          </div>
        </div>
        {goal.description && <p className="text-sm text-[var(--text-secondary)]">{goal.description}</p>}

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
          <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-3">
            <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
              Kleine stappen{steps.length ? ` · ${doneSteps} van ${steps.length}` : ''}
            </p>
            {steps.map((m) => (
              <div key={m.id} className="group flex items-center gap-2 text-sm">
                <button type="button" aria-label={m.completed ? `Niet gedaan: ${m.title}` : `Gedaan: ${m.title}`} onClick={() => onToggleMilestone?.(goal.id, m.id)} className="shrink-0 text-[var(--accent-secondary)]">
                  {m.completed ? <CheckCircle2 className="h-4 w-4 text-emerald-300" /> : <Circle className="h-4 w-4" />}
                </button>
                <span className={`flex-1 ${m.completed ? 'text-[var(--text-muted)] line-through' : 'text-[var(--text-primary)]'}`}>{m.title}</span>
                <button type="button" aria-label={`Stap weg: ${m.title}`} onClick={() => removeStep(goal, m.id)} className="p-1 text-[var(--text-muted)] hover:text-rose-300"><X className="h-3.5 w-3.5" /></button>
              </div>
            ))}
            <form onSubmit={(e) => { e.preventDefault(); addStep(goal); }} className="flex gap-2 pt-1">
              <input value={stepText[goal.id] || ''} onChange={(e) => setStepText((s) => ({ ...s, [goal.id]: e.target.value }))}
                placeholder={steps.length ? 'Nog een stap…' : 'Eerste kleine stap, bv. "3 outfits uitproberen"'} className={`${input} py-1.5 text-xs`} />
              <button type="submit" aria-label="Stap toevoegen" className="shrink-0 rounded-xl bg-[var(--surface-2)] px-3 text-[var(--text-primary)] hover:bg-[var(--accent-primary)]"><Plus className="h-4 w-4" /></button>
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

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-xl text-[var(--text-primary)]">Persoonlijke doelen</h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">Wat wil je echt? Maak het klein genoeg om te beginnen.</p>
        </div>
        <button type="button" onClick={() => setDraft({ title: '', description: '', targetDate: '' })}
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
          <div className="w-full max-w-sm space-y-4 rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-6 text-[var(--text-primary)] shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-serif text-lg">{draft.id ? 'Doel aanpassen' : 'Nieuw doel'}</h3>
            <form onSubmit={save} className="space-y-3">
              <input autoFocus value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="Wat wil je? Bv. 'Me goed voelen in mijn kleren'" className={input} />
              <textarea value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} rows={2} placeholder="Waarom is dit belangrijk voor je? (mag leeg)" className={input} />
              <label className="block text-xs text-[var(--text-secondary)]">
                Tegen wanneer? (mag leeg)
                <input type="date" value={draft.targetDate} onChange={(e) => setDraft({ ...draft, targetDate: e.target.value })} className={`${input} mt-1`} />
              </label>
              <div className="flex justify-end gap-2 pt-1">
                <button type="button" onClick={() => setDraft(null)} className="rounded-xl px-3 py-1.5 text-xs text-[var(--text-secondary)]">Annuleren</button>
                <button type="submit" disabled={!draft.title.trim()} className="rounded-xl bg-[var(--accent-primary)] px-4 py-1.5 text-xs font-medium text-white disabled:opacity-40">Opslaan</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
