import React, { useState } from 'react';
import { Battery, Plus, Trash2, AlertTriangle } from 'lucide-react';
import type { EnergyKind, MarilunaEnergyEntry, MarilunaEnergyState } from '../../types';
import {
  ENERGY_KINDS, ENERGY_LEVELS, kindInfo, emptyEnergyState, limitWarnings, wouldExceed, summarize, energyWord,
} from '../../lib/marilunaEnergy';

interface Props {
  energy?: MarilunaEnergyState;
  onUpdate: (state: MarilunaEnergyState) => void;
}

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const euro = (n: number) => `€${n.toLocaleString('nl-BE', { maximumFractionDigits: 2 })}`;
const inputCls = 'rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text-primary)]';

export const MarilunaEnergySection: React.FC<Props> = ({ energy, onUpdate }) => {
  const state = energy || emptyEnergyState();
  const [kind, setKind] = useState<EnergyKind>('beurs');
  const [date, setDate] = useState(today());
  const [title, setTitle] = useState('');
  const [revenue, setRevenue] = useState('');
  const [hours, setHours] = useState('');
  const [level, setLevel] = useState<MarilunaEnergyEntry['energy'] | null>(null);
  const [note, setNote] = useState('');
  const [showLimits, setShowLimits] = useState(false);

  const now = today();
  const isFuture = date > now;
  const warnings = limitWarnings(state, now.slice(0, 7));
  const preview = wouldExceed(state, kind, date);
  const summary = summarize(state.entries, now);
  const recent = [...state.entries].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12);
  const canAdd = !!date && (isFuture || level !== null);

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canAdd) return;
    const num = (v: string) => { const n = Number(v.replace(',', '.')); return v.trim() && Number.isFinite(n) && n >= 0 ? n : undefined; };
    const entry: MarilunaEnergyEntry = {
      id: `energy-${Date.now()}`,
      date, kind,
      title: title.trim() || kindInfo(kind).label,
      revenue: num(revenue),
      hours: num(hours),
      energy: level ?? 0,
      ...(note.trim() ? { note: note.trim().slice(0, 300) } : {}),
    };
    onUpdate({ ...state, entries: [entry, ...state.entries] });
    setTitle(''); setRevenue(''); setHours(''); setLevel(null); setNote('');
  };

  const setLimit = (k: EnergyKind, v: string) => {
    const n = Math.round(Number(v));
    const limits = { ...state.limits };
    if (v.trim() && Number.isFinite(n) && n > 0) limits[k] = n; else delete limits[k];
    onUpdate({ ...state, limits });
  };

  const setEntryEnergy = (id: string, value: MarilunaEnergyEntry['energy']) =>
    onUpdate({ ...state, entries: state.entries.map((e) => (e.id === id ? { ...e, energy: value } : e)) });

  return (
    <section id="mariluna-energy" className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4 sm:p-5 space-y-5 shadow-xs">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Battery className="w-4 h-4 text-[var(--accent-secondary)]" />
            <h2 className="font-serif text-lg text-[var(--text-primary)]">Energie-check</h2>
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">Na een beurs, sessie of verkoop: wat bracht het op, en hoe voelde je je erna? Na een paar maanden zie je zwart op wit wat je wil blijven doen.</p>
        </div>
        <button type="button" id="energy-limits-toggle" onClick={() => setShowLimits((s) => !s)} className="text-xs text-[var(--accent-secondary)] hover:text-[var(--text-primary)] font-medium shrink-0 cursor-pointer">
          {showLimits ? 'Klaar' : 'Mijn grenzen'}
        </button>
      </div>

      {showLimits && (
        <div className="rounded-xl bg-[var(--surface-2)] p-3 space-y-2">
          <p className="text-xs text-[var(--text-secondary)]">Hoogstens zoveel per maand. Leeg laten = geen grens.</p>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {ENERGY_KINDS.map((k) => (
              <label key={k.id} className="text-xs text-[var(--text-secondary)] space-y-1">
                <span className="block capitalize">{k.plural}</span>
                <input type="number" min={1} inputMode="numeric" data-limit={k.id} className={`${inputCls} w-full`} defaultValue={state.limits[k.id] ?? ''} onBlur={(e) => setLimit(k.id, e.target.value)} />
              </label>
            ))}
          </div>
        </div>
      )}

      {warnings.length > 0 && (
        <div className="energy-warning rounded-xl border border-[#A64A38]/40 bg-[#A64A38]/10 p-3 text-xs text-[var(--text-primary)] space-y-1">
          <p className="flex items-center gap-1.5 font-medium"><AlertTriangle className="w-3.5 h-3.5 text-[#A64A38]" /> Over je eigen grens</p>
          {warnings.map((w) => <p key={w}>{w}</p>)}
          <p className="text-[var(--text-secondary)]">Geen verbod, wel een seintje. Je weet waarom je die grens zette.</p>
        </div>
      )}

      <form onSubmit={add} className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {ENERGY_KINDS.map((k) => (
            <button key={k.id} type="button" onClick={() => setKind(k.id)} className={`energy-kind px-3 py-1 rounded-full text-xs font-medium cursor-pointer border ${kind === k.id ? 'bg-[var(--accent-secondary)] text-[#1E1B1F] border-transparent' : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'}`}>{k.label}</button>
          ))}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
          <input type="date" aria-label="Datum" value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} />
          <input id="energy-title" placeholder="Wat? (bv. Beurs Gent)" value={title} onChange={(e) => setTitle(e.target.value)} className={`${inputCls} sm:col-span-3`} />
          <input id="energy-revenue" inputMode="decimal" placeholder="Opbrengst €" value={revenue} onChange={(e) => setRevenue(e.target.value)} className={inputCls} />
          <input id="energy-hours" inputMode="decimal" placeholder="Uren (incl. voorbereiding)" value={hours} onChange={(e) => setHours(e.target.value)} className={inputCls} />
          <input placeholder="Notitie (mag leeg)" value={note} onChange={(e) => setNote(e.target.value)} className={`${inputCls} sm:col-span-2`} />
        </div>
        {isFuture ? (
          <p className="text-xs text-[var(--text-secondary)]">Dit ligt in de toekomst: je zet het als gepland. Hoe je je voelde vul je erna in.</p>
        ) : (
          <div className="space-y-1">
            <p className="text-xs text-[var(--text-secondary)]">Hoe voelde je je erna?</p>
            <div className="flex flex-wrap gap-1.5">
              {ENERGY_LEVELS.map((l) => (
                <button key={l.value} type="button" data-energy={l.value} onClick={() => setLevel(l.value)} title={l.label}
                  className={`px-3 py-1.5 rounded-xl text-sm border cursor-pointer ${level === l.value ? 'border-[var(--accent-secondary)] bg-[var(--surface-2)]' : 'border-[var(--border-subtle)]'}`}>
                  {l.emoji} <span className="text-xs text-[var(--text-secondary)]">{l.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        {preview && <p className="energy-preview text-xs text-[#C77B64]">{preview}</p>}
        <button type="submit" id="energy-add" disabled={!canAdd} className="flex items-center gap-1.5 rounded-xl bg-[#5A3548] text-white px-4 py-2 text-sm font-medium hover:bg-[#70445A] disabled:opacity-40 cursor-pointer">
          <Plus className="w-4 h-4" /> {isFuture ? 'Zet als gepland' : 'Bewaar'}
        </button>
      </form>

      {summary.length > 0 && (
        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-secondary)]">Zwart op wit</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {summary.map((s) => (
              <div key={s.kind} className="energy-summary rounded-xl bg-[var(--surface-2)] p-3 text-xs space-y-0.5">
                <p className="text-sm font-medium text-[var(--text-primary)] capitalize">{s.count} {s.count === 1 ? kindInfo(s.kind).label.toLowerCase() : kindInfo(s.kind).plural}</p>
                <p className="text-[var(--text-secondary)]">Samen {euro(s.revenue)}{s.perHour !== null ? ` · ${euro(s.perHour)} per uur` : ''}</p>
                <p className={s.avgEnergy !== null && s.avgEnergy <= -0.5 ? 'text-[#C77B64]' : s.avgEnergy !== null && s.avgEnergy >= 1 ? 'text-[#7FA88F]' : 'text-[var(--text-secondary)]'}>
                  Gemiddeld: {energyWord(s.avgEnergy)} {ENERGY_LEVELS.find((l) => l.value === Math.round(s.avgEnergy ?? 0))?.emoji}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {recent.length > 0 && (
        <ul className="space-y-1.5">
          {recent.map((e) => {
            const planned = e.date > now;
            return (
              <li key={e.id} className="energy-entry flex items-center gap-2 rounded-xl bg-[var(--surface-2)] px-3 py-2 text-xs">
                <span className="font-mono text-[var(--text-secondary)] shrink-0">{e.date}</span>
                <span className="text-[var(--text-primary)] flex-1 min-w-0 truncate">{e.title}{e.note ? <span className="text-[var(--text-secondary)]"> · {e.note}</span> : null}</span>
                {e.revenue !== undefined && <span className="text-[var(--text-secondary)] shrink-0">{euro(e.revenue)}</span>}
                {planned ? (
                  <span className="text-[var(--accent-secondary)] shrink-0">gepland</span>
                ) : (
                  <select aria-label="Energie" value={e.energy} onChange={(ev) => setEntryEnergy(e.id, Number(ev.target.value) as MarilunaEnergyEntry['energy'])} className="bg-transparent text-sm shrink-0 cursor-pointer">
                    {ENERGY_LEVELS.map((l) => <option key={l.value} value={l.value}>{l.emoji}</option>)}
                  </select>
                )}
                <button type="button" title="Weghalen" onClick={() => { if (window.confirm(`"${e.title}" weghalen?`)) onUpdate({ ...state, entries: state.entries.filter((x) => x.id !== e.id) }); }} className="p-0.5 text-[var(--text-muted)] hover:text-[#C77B64] cursor-pointer shrink-0">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
