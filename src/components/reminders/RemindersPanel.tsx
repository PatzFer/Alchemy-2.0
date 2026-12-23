import React, { useState } from 'react';
import { Trash2, Plus } from 'lucide-react';
import { niceDate, reminderCatalog, yearTotal, type LifeContract, type LifeReminderRealm, type LifeReminderState } from '../../lib/lifeReminders';

interface Props {
  realm: LifeReminderRealm;
  state: LifeReminderState;
  onChange: (next: LifeReminderState) => void;
}

const field = 'w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none';
const card = 'rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4 sm:p-5 space-y-3';

export const RemindersPanel: React.FC<Props> = ({ realm, state, onChange }) => {
  const accent = realm === 'mariluna' ? '#B07AA1' : '#7FA88F';
  const contracts = (state.contracts || []).filter((c) => c.realm === realm);
  const [draft, setDraft] = useState<{ name: string; price: string; period: 'maand' | 'jaar'; renewDate: string; kind: 'abo' | 'verzekering' }>({ name: '', price: '', period: 'maand', renewDate: '', kind: realm === 'mariluna' ? 'abo' : 'verzekering' });
  const dates = state.dates || {};
  const setDates = (patch: Partial<NonNullable<LifeReminderState['dates']>>) => onChange({ ...state, dates: { ...dates, ...patch } });
  const off = new Set(state.off || []);
  const custom = (state.custom || []).filter((c) => c.realm === realm);
  const [own, setOwn] = useState({ title: '', date: '' });
  const addOwn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!own.title.trim() || !own.date) return;
    onChange({ ...state, custom: [...(state.custom || []), { id: `cr-${Date.now()}`, realm, title: own.title.trim().slice(0, 120), date: own.date }] });
    setOwn({ title: '', date: '' });
  };

  const addContract = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.name.trim()) return;
    const price = Number(draft.price.replace(',', '.'));
    const c: LifeContract = {
      id: `ct-${Date.now()}`,
      realm,
      kind: draft.kind,
      name: draft.name.trim().slice(0, 80),
      price: Number.isFinite(price) && price > 0 ? price : undefined,
      period: draft.period,
      renewDate: draft.renewDate || undefined,
    };
    onChange({ ...state, contracts: [...(state.contracts || []), c] });
    setDraft({ ...draft, name: '', price: '', renewDate: '' });
  };

  return (
    <div className="space-y-4" id={`reminders-${realm}`}>
      {realm === 'personal' && (
        <section className={card} id="reminder-dates">
          <div>
            <h3 className="font-serif text-lg text-[var(--text-primary)]">Datums die ik voor je onthoud</h3>
            <p className="text-xs text-[var(--text-secondary)]">Vul in wat je weet. Ik geef op tijd een seintje, jij hoeft er niet meer aan te denken.</p>
          </div>
          <label className="block space-y-1 text-xs text-[var(--text-secondary)]">
            <span>Spiraaltje geplaatst op</span>
            <div className="flex gap-2">
              <input type="date" id="iud-placed" className={field} value={dates.iudPlaced || ''} onChange={(e) => setDates({ iudPlaced: e.target.value || undefined })} />
              <select id="iud-years" className={`${field} w-32`} value={dates.iudYears || ''} onChange={(e) => setDates({ iudYears: e.target.value ? Number(e.target.value) : undefined })}>
                <option value="">werkt … jaar</option>
                {[3, 4, 5, 6, 7, 8].map((n) => <option key={n} value={n}>{n} jaar</option>)}
              </select>
            </div>
            <span className="block text-[10px] text-[var(--text-muted)]">Hoe lang het werkt hangt af van het type: vraag het na bij je gynaecoloog. Het seintje op je gsm zegt nooit waarover het gaat.</span>
          </label>
          <label className="block space-y-1 text-xs text-[var(--text-secondary)]">
            <span>Identiteitskaart vervalt op</span>
            <input type="date" id="id-expires" className={field} value={dates.idCardExpires || ''} onChange={(e) => setDates({ idCardExpires: e.target.value || undefined })} />
          </label>
          <label className="block space-y-1 text-xs text-[var(--text-secondary)]">
            <span>Paspoort vervalt op</span>
            <input type="date" id="passport-expires" className={field} value={dates.passportExpires || ''} onChange={(e) => setDates({ passportExpires: e.target.value || undefined })} />
          </label>
        </section>
      )}

      <section className={card} id="reminder-contracts">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="font-serif text-lg text-[var(--text-primary)]">{realm === 'mariluna' ? 'Abonnementen & tools' : 'Verzekeringen & abonnementen'}</h3>
            <p className="text-xs text-[var(--text-secondary)]">Twee weken voor iets jaarlijks verlengt, vraag ik of je het nog nodig hebt.</p>
          </div>
          {contracts.length > 0 && <span className="whitespace-nowrap text-xs text-[var(--text-secondary)]" id="contracts-total">{yearTotal(contracts)}/jaar</span>}
        </div>
        {contracts.length > 0 && (
          <ul className="space-y-1.5">
            {contracts.map((c) => (
              <li key={c.id} className="contract-row flex items-center gap-2 rounded-xl bg-[var(--surface-2)] px-3 py-2 text-sm">
                <span className="flex-1 min-w-0">
                  <span className="block truncate text-[var(--text-primary)]">{c.kind === 'verzekering' ? '🛡️ ' : ''}{c.name}</span>
                  <span className="block text-[11px] text-[var(--text-muted)]">
                    {c.price ? `€${c.price.toLocaleString('nl-BE')} per ${c.period}` : 'geen prijs'}
                    {c.renewDate ? ` · verlengt ${niceDate(c.renewDate)}` : ''}
                  </span>
                </span>
                <button type="button" className="contract-delete p-1 text-[var(--text-muted)] hover:text-[var(--status-danger)]" title="Verwijderen"
                  onClick={() => { if (window.confirm(`${c.name} uit de lijst halen?`)) onChange({ ...state, contracts: (state.contracts || []).filter((x) => x.id !== c.id) }); }}>
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={addContract} className="space-y-2" id="contract-form">
          <div className="flex gap-2">
            <input id="contract-name" className={field} placeholder={realm === 'mariluna' ? 'Bv. Canva, website, Zoom' : 'Bv. brandverzekering, Netflix'} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            {realm === 'personal' && (
              <select className={`${field} w-36`} value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as 'abo' | 'verzekering' })}>
                <option value="verzekering">verzekering</option>
                <option value="abo">abonnement</option>
              </select>
            )}
          </div>
          <div className="flex gap-2">
            <input id="contract-price" inputMode="decimal" className={`${field} w-24`} placeholder="€" value={draft.price} onChange={(e) => setDraft({ ...draft, price: e.target.value })} />
            <select id="contract-period" className={`${field} w-28`} value={draft.period} onChange={(e) => setDraft({ ...draft, period: e.target.value as 'maand' | 'jaar' })}>
              <option value="maand">/maand</option>
              <option value="jaar">/jaar</option>
            </select>
            <input id="contract-renew" type="date" className={field} title="Verlengt op (mag leeg)" value={draft.renewDate} onChange={(e) => setDraft({ ...draft, renewDate: e.target.value })} />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] text-[var(--text-muted)]">Datum = wanneer het verlengt. Mag leeg.</span>
            <button type="submit" id="contract-add" className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold text-[#1E1B1F]" style={{ background: accent }}>
              <Plus className="h-3.5 w-3.5" /> Toevoegen
            </button>
          </div>
        </form>
      </section>

      {realm === 'mariluna' && (
        <section className={card}>
          <label className="flex items-start gap-3 text-sm text-[var(--text-primary)]">
            <input type="checkbox" id="invoices-companies" className="mt-1" checked={!!state.invoicesCompanies} onChange={(e) => onChange({ ...state, invoicesCompanies: e.target.checked })} />
            <span>
              Ik factureer ook aan bedrijven
              <span className="block text-xs text-[var(--text-secondary)]">Dan herinner ik je aan e-facturatie (Peppol). Nu niet nodig als je enkel aan particulieren factureert.</span>
            </span>
          </label>
        </section>
      )}

      <section className={card} id="reminder-custom">
        <div>
          <h3 className="font-serif text-lg text-[var(--text-primary)]">Zelf iets laten onthouden</h3>
          <p className="text-xs text-[var(--text-secondary)]">Op die dag staat het op Vandaag en krijg je in de voormiddag een seintje.</p>
        </div>
        {custom.length > 0 && (
          <ul className="space-y-1.5">
            {[...custom].sort((a, b) => a.date.localeCompare(b.date)).map((c) => (
              <li key={c.id} className="custom-row flex items-center gap-2 rounded-xl bg-[var(--surface-2)] px-3 py-2 text-sm">
                <span className="flex-1 min-w-0 truncate text-[var(--text-primary)]">{c.title}</span>
                <span className="text-[11px] text-[var(--text-muted)]">{niceDate(c.date)}</span>
                <button type="button" className="p-1 text-[var(--text-muted)] hover:text-[var(--status-danger)]" title="Verwijderen"
                  onClick={() => onChange({ ...state, custom: (state.custom || []).filter((x) => x.id !== c.id) })}>
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={addOwn} className="flex gap-2" id="custom-form">
          <input id="custom-title" className={field} placeholder="Waaraan moet ik denken?" value={own.title} onChange={(e) => setOwn({ ...own, title: e.target.value })} />
          <input id="custom-date" type="date" className={`${field} w-40`} value={own.date} onChange={(e) => setOwn({ ...own, date: e.target.value })} />
          <button type="submit" id="custom-add" className="rounded-full px-3 text-xs font-semibold text-[#1E1B1F]" style={{ background: accent }}><Plus className="h-4 w-4" /></button>
        </form>
      </section>

      <section className={card} id="reminder-catalog">
        <div>
          <h3 className="font-serif text-lg text-[var(--text-primary)]">Waar Jarvis aan denkt</h3>
          <p className="text-xs text-[var(--text-secondary)]">Op het juiste moment komt er één kaartje op Vandaag. Zet uit wat niet voor jou is.</p>
        </div>
        <ul className="space-y-1.5">
          {reminderCatalog(realm).map((r) => (
            <li key={r.id} className="flex items-center gap-3 text-sm">
              <button type="button" data-reminder={r.id} aria-pressed={!off.has(r.id)}
                onClick={() => onChange({ ...state, off: off.has(r.id) ? (state.off || []).filter((x) => x !== r.id) : [...(state.off || []), r.id] })}
                className="h-5 w-9 shrink-0 rounded-full p-0.5 transition" style={{ background: off.has(r.id) ? 'var(--surface-3, #3a3540)' : accent }}>
                <span className={`block h-4 w-4 rounded-full bg-white transition ${off.has(r.id) ? '' : 'translate-x-4'}`} />
              </button>
              <span className="min-w-0">
                <span className={`block ${off.has(r.id) ? 'text-[var(--text-muted)] line-through' : 'text-[var(--text-primary)]'}`}>{r.title}</span>
                <span className="block text-[11px] text-[var(--text-muted)]">{r.about}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
};
