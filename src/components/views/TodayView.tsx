import React, { useState } from 'react';
import { Sparkles, Check, Shuffle, Circle, CheckCircle2, CalendarDays, Droplet, Plus, ArrowRight, Moon, Footprints } from 'lucide-react';
import { formatBottles } from '../../lib/todayDashboard';
import type { CalendarEvent, DailyCheckIn, EnergyLevel, Task, ActiveWorldFilter } from '../../types';
import { dayEntries, dayLine, ENERGY_TAPS, isLowEnergy } from '../../lib/todayPlan';
import { greeting } from '../../lib/checkIn';
import { tarotOf } from '../../lib/tarot';
import { TarotCardFace } from '../ritual/TarotCardFace';
import { DAILY_STEPS_GOAL, stepsLine } from '../../lib/stepsGoal';
import type { WeekRange } from '../../lib/weekReview';

/**
 * Vandaag: het enige scherm dat je elke dag nodig hebt.
 * Eén zin, check-in met één tik, Jarvis kiest één ding, je dag op uur, water en je kaart.
 */
interface Props {
  tasks: Task[];
  events: CalendarEvent[];
  today: string;
  activeWorld: ActiveWorldFilter;
  restDay: boolean;
  checkIn?: DailyCheckIn;
  onCheckIn: (energy: EnergyLevel) => void;
  onOpenCheckInDetails: () => void;
  onToggleTask: (id: string) => void;
  onMoveTask: (id: string) => void;
  onMoveTasks: (ids: string[]) => void;
  waterBottles: number;
  waterTarget: number;
  onAddWater: (bottles: number) => void;
  /** Geschat lijfritme (Privé), als ze een regeldag aanduidde. */
  bodyRhythm?: import('../../lib/bodyRhythm').RhythmEstimate | null;
  onOpenRhythm?: () => void;
  /** Stappen van vandaag (Health Connect), als die er zijn. */
  steps?: number;
  tarot?: number;
  onDrawCard: () => void;
  /** Dagritueel (intentie en avondzin), open als je op je kaart tikt. */
  ritual?: React.ReactNode;
  /** Melding als de app 's ochtends taken van eerder zelf doorschoof. */
  shiftedNote?: string | null;
  /** Iets waar je niet altijd aan denkt (belasting, kwartaal, kleerkast). */
  lifeReminder?: import('../../lib/lifeReminders').DueLifeReminder | null;
  onLifeReminder?: (action: 'plan' | 'done' | 'later' | 'off') => void;
  reviewInvite?: WeekRange | null;
  onOpenReview: () => void;
  onOpenWeek: () => void;
}

const dot = (realm: string) => (realm === 'mariluna' ? 'bg-[#B07AA1]' : 'bg-[#7FA88F]');

export const TodayView: React.FC<Props> = (p) => {
  const [altIndex, setAltIndex] = useState(0);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [ritualOpen, setRitualOpen] = useState(false);
  const entries = dayEntries(p.tasks, p.events, p.today, p.activeWorld);
  const open = entries.filter((e) => e.kind === 'taak');
  const doneToday = p.tasks.filter((t) => t.status === 'completed' && t.dueDate === p.today && (p.activeWorld === 'all' || t.realm === p.activeWorld)).length;
  const energy = p.checkIn?.energy;
  const low = isLowEnergy(energy);
  // Bij weinig energie stelt Jarvis alleen het belangrijkste voor.
  const pool = low ? (open.filter((e) => e.task?.priority === 'high').length ? open.filter((e) => e.task?.priority === 'high') : open.slice(0, 1)) : open;
  const suggestion = pool.length ? pool[altIndex % pool.length] : undefined;
  const restIds = low ? open.filter((e) => e.task?.priority !== 'high' && e.id !== suggestion?.id).map((e) => e.id) : [];
  const card = tarotOf(p.tarot);
  const hour = new Date().getHours();

  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-24" id="today-view">
      {p.reviewInvite && (
        <button type="button" id="today-review-invite" onClick={p.onOpenReview} className="flex w-full items-center gap-3 rounded-3xl border border-[var(--accent-secondary)]/60 bg-[var(--surface-1)] p-4 text-left">
          <Moon size={18} className="shrink-0 text-[var(--accent-secondary)]" />
          <span className="flex-1 text-sm"><span className="font-medium">Zondag: even terugblikken.</span> <span className="text-[var(--text-secondary)]">Daarna ligt je nieuwe week klaar.</span></span>
          <ArrowRight size={16} className="text-[var(--text-muted)]" />
        </button>
      )}

      {p.lifeReminder && p.onLifeReminder && (
        <section id="today-life-reminder" className={`rounded-3xl border bg-[var(--surface-1)] p-4 ${p.lifeReminder.realm === 'mariluna' ? 'border-[#9B7BB8]/50' : 'border-[#7FA88F]/50'}`}>
          <p className="text-[10px] uppercase tracking-widest text-[var(--text-muted)]">Jarvis denkt even mee · {p.lifeReminder.title}</p>
          <p id="today-life-line" className="mt-1 text-sm text-[var(--text-primary)]">{p.lifeReminder.line}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" id="life-plan" onClick={() => p.onLifeReminder?.('plan')} className="rounded-full bg-[var(--accent-secondary)] px-3 py-1.5 text-xs font-semibold text-[#1E1B1F]">Zet in mijn taken</button>
            <button type="button" id="life-done" onClick={() => p.onLifeReminder?.('done')} className="rounded-full border border-[var(--border-subtle)] px-3 py-1.5 text-xs text-[var(--text-primary)]">Al gedaan ✓</button>
            <button type="button" id="life-later" onClick={() => p.onLifeReminder?.('later')} className="rounded-full px-3 py-1.5 text-xs text-[var(--text-secondary)]">Over een paar dagen</button>
            <button type="button" id="life-off" onClick={() => p.onLifeReminder?.('off')} className="rounded-full px-3 py-1.5 text-xs text-[var(--text-muted)]">Niet voor mij</button>
          </div>
        </section>
      )}

      <section className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5">
        <p className="font-serif text-2xl text-[var(--text-primary)]">{greeting(hour)} Patz</p>
        <p id="today-line" className="mt-1 text-sm text-[var(--text-secondary)]">{dayLine({ taskCount: open.length, eventCount: entries.length - open.length, energy, restDay: p.restDay, done: doneToday })}</p>
        {p.shiftedNote && <p id="today-shifted" className="mt-2 text-xs text-[var(--accent-secondary)]">{p.shiftedNote}</p>}
        <div className="mt-4">
          <p className="text-xs text-[var(--text-muted)]">{energy ? 'Je check-in' : 'Hoe voel je je?'}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {ENERGY_TAPS.map((t) => (
              <button key={t.level} type="button" data-energy={t.level} onClick={() => p.onCheckIn(t.level)} title={t.label}
                className={`rounded-xl border px-3 py-2 text-lg cursor-pointer ${energy === t.level ? 'border-[var(--accent-secondary)] bg-[var(--surface-2)]' : 'border-[var(--border-subtle)] opacity-80'}`}>{t.emoji}</button>
            ))}
            <button type="button" onClick={p.onOpenCheckInDetails} className="text-[11px] text-[var(--text-muted)] underline-offset-2 hover:underline cursor-pointer">😴 Slaap en meer ingeven</button>
          </div>
        </div>
      </section>

      {open.length > 0 && (
        <section id="today-pick" className="rounded-3xl border border-[var(--accent-secondary)]/50 bg-[var(--surface-1)] p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--accent-secondary)]"><Sparkles size={16} />Jarvis kiest voor jou</div>
          {suggestion && (focusId === suggestion.id ? (
            <p className="mt-2 text-sm">Je bent bezig met <span className="font-medium">{suggestion.title}</span>. Vink het af in je dag als het klaar is.</p>
          ) : (
            <div className="mt-2 space-y-3">
              <p className="text-sm text-[var(--text-primary)]">Begin met: <span id="today-pick-title" className="font-medium">{suggestion.title}</span>{suggestion.time ? <span className="text-[var(--text-secondary)]"> ({suggestion.time})</span> : null}</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" id="today-pick-ok" onClick={() => setFocusId(suggestion.id)} className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-secondary)] px-4 py-1.5 text-xs font-semibold text-[#1E1B1F] cursor-pointer"><Check size={14} /> Ok</button>
                {pool.length > 1 && <button type="button" id="today-pick-other" onClick={() => setAltIndex((i) => i + 1)} className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-4 py-1.5 text-xs text-[var(--text-secondary)] cursor-pointer"><Shuffle size={14} /> Iets anders</button>}
              </div>
            </div>
          ))}
          {low && restIds.length > 0 && (
            <button type="button" id="today-shift-rest" onClick={() => p.onMoveTasks(restIds)} className="mt-3 text-xs text-[var(--accent-secondary)] underline-offset-2 hover:underline cursor-pointer">
              Schuif de rest ({restIds.length}) op naar een betere dag
            </button>
          )}
        </section>
      )}

      <section className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5">
        <div className="flex items-center justify-between">
          <div className="text-sm font-semibold text-[var(--accent-secondary)]">Je dag</div>
          <button type="button" onClick={p.onOpenWeek} className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer">Je week <ArrowRight size={13} /></button>
        </div>
        {entries.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--text-muted)]">Een lege dag. {doneToday > 0 ? `Je vinkte er al ${doneToday} af.` : ''}</p>
        ) : (
          <ul className="mt-3 space-y-1" id="today-day">
            {entries.map((e) => (
              <li key={e.id} className={`today-entry flex items-center gap-2 rounded-xl px-2 py-1.5 text-sm ${focusId === e.id ? 'bg-[var(--surface-2)]' : ''}`}>
                <span className="w-11 shrink-0 font-mono text-xs text-[var(--text-secondary)]">{e.time || '—'}</span>
                <span className={`h-2 w-2 shrink-0 rounded-full ${dot(e.realm)}`} title={e.realm === 'mariluna' ? 'Mariluna' : 'Privé'} />
                {e.kind === 'taak' ? (
                  <button type="button" onClick={() => p.onToggleTask(e.id)} aria-label={`Klaar: ${e.title}`} className="today-check flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer group">
                    <Circle size={17} className="shrink-0 text-[var(--text-muted)] group-hover:text-[var(--accent-secondary)]" />
                    <span className="min-w-0 flex-1 truncate">{e.title}</span>
                  </button>
                ) : (
                  <span className="flex min-w-0 flex-1 items-center gap-2"><CalendarDays size={17} className="shrink-0 text-[var(--text-muted)]" /><span className="min-w-0 flex-1 truncate">{e.title}</span></span>
                )}
                {e.kind === 'taak' && <button type="button" onClick={() => p.onMoveTask(e.id)} aria-label={`Schuif op: ${e.title}`} className="today-move shrink-0 rounded-full px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--surface-2)] cursor-pointer">Schuif op</button>}
              </li>
            ))}
          </ul>
        )}
        {doneToday > 0 && entries.length > 0 && <p className="mt-2 flex items-center gap-1 px-2 text-[11px] text-[#7FA88F]"><CheckCircle2 size={13} /> {doneToday} al gedaan vandaag</p>}
      </section>

      <div className="grid grid-cols-2 gap-3">
        <section id="today-water" className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--accent-secondary)]"><Droplet size={16} />Water</div>
          <p className="mt-2 font-serif text-2xl"><span id="today-water-count">{formatBottles(p.waterBottles)}</span><span className="text-sm text-[var(--text-muted)]"> / {p.waterTarget} flessen</span></p>
          <div className="mt-2 h-1.5 rounded-full bg-[var(--surface-2)]"><div className="h-full rounded-full bg-[#7FA8C8]" style={{ width: `${Math.min(100, (p.waterBottles / Math.max(1, p.waterTarget)) * 100)}%` }} /></div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <button type="button" id="today-water-add" onClick={() => p.onAddWater(1)} className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-3 py-1.5 text-xs cursor-pointer hover:bg-[var(--surface-2)]"><Plus size={13} /> Fles</button>
            <button type="button" id="today-water-glass" onClick={() => p.onAddWater(1 / 3)} className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-3 py-1.5 text-xs cursor-pointer hover:bg-[var(--surface-2)]"><Plus size={13} /> Glas</button>
          </div>
        </section>
        <section id="today-card" className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--accent-secondary)]"><Sparkles size={16} />Kaart van de dag</div>
          {card ? (
            <button type="button" id="today-card-open" onClick={() => setRitualOpen((o) => !o)} aria-expanded={ritualOpen} className="mt-2 flex w-full items-start gap-3 text-left cursor-pointer">
              <TarotCardFace card={card} size="sm" />
              <span className="min-w-0">
                <span className="block font-serif text-sm text-[var(--text-primary)]">{card.name}</span>
                <span className="mt-0.5 block text-[11px] leading-snug text-[var(--text-secondary)]">{card.today}</span>
              </span>
            </button>
          ) : (
            <button type="button" id="today-draw" onClick={p.onDrawCard} className="mt-2 flex h-24 w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--accent-secondary)]/70 text-sm cursor-pointer hover:bg-[var(--surface-2)]">
              <Sparkles size={15} className="text-[var(--accent-secondary)]" /> Trek je kaart
            </button>
          )}
        </section>
      </div>
      {typeof p.steps === 'number' && (
        <section id="today-steps" className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--accent-secondary)]"><Footprints size={16} />Stappen</div>
            <span className="font-serif text-lg"><span id="today-steps-count">{p.steps.toLocaleString('nl-BE')}</span><span className="text-xs text-[var(--text-muted)]"> / {DAILY_STEPS_GOAL.toLocaleString('nl-BE')}</span></span>
          </div>
          <div className="mt-2 h-2 rounded-full bg-[var(--surface-2)]"><div className="h-full rounded-full bg-[#7FA88F] transition-all" style={{ width: `${Math.min(100, (p.steps / DAILY_STEPS_GOAL) * 100)}%` }} /></div>
          <p id="today-steps-line" className="mt-2 text-xs text-[var(--text-secondary)]">{stepsLine(p.steps)}{p.steps >= 1000 ? ` Telt mee als ±${Math.min(180, Math.round(p.steps / 100))} min beweging.` : ''}</p>
        </section>
      )}
      {p.bodyRhythm && (() => {
        const r = p.bodyRhythm;
        const [y, m, d] = p.today.split('-').map(Number);
        const [ny, nm, nd] = r.nextStart.split('-').map(Number);
        const left = Math.round((Date.UTC(ny, nm - 1, nd) - Date.UTC(y, m - 1, d)) / 86400000);
        return (
          <button type="button" id="today-rhythm" onClick={p.onOpenRhythm} className="w-full rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4 text-left cursor-pointer hover:bg-[var(--surface-2)]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--accent-secondary)]"><Moon size={16} />Lijfritme</div>
              <span className="text-xs text-[var(--text-muted)]">dag {r.day} · {left <= 0 ? 'regels kunnen nu komen' : left === 1 ? 'regels morgen' : `nog ±${left} dagen`}</span>
            </div>
            <p className="mt-1.5 text-sm text-[var(--text-primary)]">Waarschijnlijk <strong>{r.phase.name.toLowerCase()}</strong> ({r.phase.season}).</p>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{r.phase.plan}</p>
          </button>
        );
      })()}
      {card && ritualOpen && p.ritual}
      {card && !ritualOpen && p.ritual && <p className="px-2 text-center text-[11px] text-[var(--text-muted)]">Tik op je kaart voor je intentie en je avondzin.</p>}
    </div>
  );
};
