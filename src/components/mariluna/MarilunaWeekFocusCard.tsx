import React, { useState } from 'react';
import { Target, Plus, X, Check, Sparkles } from 'lucide-react';
import type { Idea } from '../../types';
import {
  MAX_WEEK_FOCUS,
  getIsoWeekKey,
  getWeekNumber,
  getWeekFocusIdeas,
  getWeekFocusCandidates,
  canAddWeekFocus,
} from '../../lib/weekFocus';

interface Props {
  ideas: Idea[];
  onSaveIdea?: (idea: Partial<Idea>) => void;
  onAskJarvis?: (prompt: string) => void;
}

/** Weekly choice: pick 1–3 Mariluna ideas to work on this week, the rest may rest. */
export const MarilunaWeekFocusCard: React.FC<Props> = ({ ideas, onSaveIdea, onAskJarvis }) => {
  const weekKey = getIsoWeekKey();
  const chosen = getWeekFocusIdeas(ideas, weekKey);
  const candidates = getWeekFocusCandidates(ideas, weekKey);
  const canAdd = canAddWeekFocus(ideas, weekKey);
  const [picking, setPicking] = useState(false);

  const choose = (idea: Idea) => {
    if (!canAdd) return;
    onSaveIdea?.({ id: idea.id, weekFocus: weekKey });
    if (chosen.length + 1 >= MAX_WEEK_FOCUS) setPicking(false);
  };
  const remove = (idea: Idea) => onSaveIdea?.({ id: idea.id, weekFocus: undefined });

  return (
    <section
      id="mariluna-week-focus"
      className="rounded-2xl border border-[var(--accent-secondary)]/50 bg-[var(--surface-1)] p-4 sm:p-5 space-y-3 shadow-xs"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2">
          <Target className="w-4 h-4 mt-1 text-[var(--accent-secondary)] shrink-0" />
          <div>
            <h3 className="font-serif text-base text-[var(--text-primary)] font-medium">
              Weekkeuze · week {getWeekNumber(weekKey)}
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Kies 1 tot 3 ideeën om deze week aan te werken. De rest mag rustig in je braindump blijven.
            </p>
          </div>
        </div>
        <span className="text-[11px] font-medium text-[var(--accent-secondary)] shrink-0">
          {chosen.length}/{MAX_WEEK_FOCUS}
        </span>
      </div>

      {chosen.length > 0 ? (
        <ul className="space-y-2">
          {chosen.map((idea) => (
            <li
              key={idea.id}
              className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border-subtle)]"
            >
              <span className="text-sm text-[var(--text-primary)] truncate">{idea.title}</span>
              <button
                type="button"
                onClick={() => remove(idea)}
                aria-label={`${idea.title} uit weekkeuze halen`}
                className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-1)] shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs italic text-[var(--text-muted)]">Nog niets gekozen voor deze week.</p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {canAdd && candidates.length > 0 && (
          <button
            type="button"
            onClick={() => setPicking((v) => !v)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] hover:border-[var(--accent-secondary)]"
          >
            <Plus className="w-3.5 h-3.5" />
            {picking ? 'Klaar met kiezen' : 'Kies uit braindump'}
          </button>
        )}
        {onAskJarvis && candidates.length + chosen.length > 1 && (
          <button
            type="button"
            onClick={() =>
              onAskJarvis(
                'Help me uit mijn Mariluna-braindump 1 tot 3 ideeën te kiezen om deze week aan te werken. Kijk naar wat haalbaar is en wat het meest oplevert, en zeg kort waarom. De rest mag blijven liggen.'
              )
            }
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs text-[var(--accent-secondary)] hover:text-[var(--text-primary)]"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Laat Jarvis meedenken
          </button>
        )}
        {candidates.length === 0 && chosen.length === 0 && (
          <span className="text-xs text-[var(--text-muted)]">Zet eerst een idee in je braindump.</span>
        )}
      </div>

      {picking && canAdd && (
        <ul className="max-h-64 overflow-y-auto space-y-1.5 border-t border-[var(--border-subtle)] pt-3">
          {candidates.map((idea) => (
            <li key={idea.id}>
              <button
                type="button"
                onClick={() => choose(idea)}
                className="w-full flex items-center justify-between gap-2 p-2 rounded-lg text-left text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)]"
              >
                <span className="truncate">{idea.title}</span>
                <Check className="w-3.5 h-3.5 shrink-0 text-[var(--accent-secondary)]" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
