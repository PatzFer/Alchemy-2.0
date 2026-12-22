import React, { useMemo, useState } from 'react';
import { Sun, CalendarDays, Briefcase, Heart, Circle, Droplet, Utensils, Sparkles, ArrowRight, Check, Shuffle, Archive } from 'lucide-react';
import type { CalendarEvent, Idea, Project, Task } from '../../types';
import type { BodyToday } from '../../lib/todayDashboard';
import type { WorkSchedule } from '../../lib/dayGuard';
import { planWeek, addDays, dayLabel } from '../../lib/weekPlanner';
import { projectProgress, projectsInProgress } from '../../lib/projectProgress';

/**
 * SCHETS van de nieuwe, eenvoudige app. Alleen kijken: hier wordt niets bewaard of veranderd.
 * Gebruikt je echte taken, afspraken, projecten en water om te tonen hoe het zou voelen.
 */
interface Props {
  tasks: Task[];
  events: CalendarEvent[];
  projects: Project[];
  ideas: Idea[];
  body?: BodyToday;
  schedule: WorkSchedule;
  today: string;
}

type Screen = 'vandaag' | 'week' | 'mariluna' | 'prive';

interface DayItem { key: string; time: string; title: string; realm: string; kind: 'taak' | 'afspraak'; minutes?: number }

const dot = (realm: string) => (realm === 'mariluna' ? 'bg-[#B07AA1]' : 'bg-[#7FA88F]');
const Card: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
  <section className={`rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 ${className}`}>{children}</section>
);
const Note: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="rounded-xl border border-dashed border-[var(--accent-secondary)]/50 px-3 py-2 text-[11px] text-[var(--accent-secondary)]">✎ {children}</p>
);

export const SketchView: React.FC<Props> = ({ tasks, events, projects, ideas, body, schedule, today }) => {
  const [screen, setScreen] = useState<Screen>('vandaag');
  const [checkin, setCheckin] = useState<number | null>(null);
  const [altIndex, setAltIndex] = useState(0);
  const [okd, setOkd] = useState(false);

  // Hoe de week eruit zou zien als het plan vanzelf klaarligt (niet bewaard).
  const plan = useMemo(() => planWeek({ tasks, projects, events, schedule, startDate: today, nowHour: 7 }), [tasks, projects, events, schedule, today]);
  const itemsFor = (date: string): DayItem[] => {
    const fixed = tasks.filter((t) => t.status !== 'completed' && t.dueDate === date).map((t) => ({ key: t.id, time: t.plannedTime || '', title: t.title, realm: t.realm, kind: 'taak' as const, minutes: t.estimatedDuration }));
    const planned = plan.items.filter((i) => i.date === date).map((i) => ({ key: i.taskId, time: i.time, title: i.title, realm: i.realm, kind: 'taak' as const, minutes: i.minutes }));
    const evs = events.filter((e) => e.date === date).map((e) => ({ key: e.id, time: e.startTime || '', title: e.title, realm: e.realm, kind: 'afspraak' as const }));
    const seen = new Set<string>();
    return [...fixed, ...planned, ...evs].filter((i) => (seen.has(i.key) ? false : (seen.add(i.key), true))).sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
  };
  const todayItems = itemsFor(today);
  const todayTasks = todayItems.filter((i) => i.kind === 'taak');
  const suggestion = todayTasks[altIndex % Math.max(1, todayTasks.length)];
  const nowProjects = projectsInProgress(projects);
  const marilunaIdeas = ideas.filter((i) => i.realm === 'mariluna' && i.status !== 'archived');

  const tabs: { id: Screen; label: string; icon: React.FC<{ size?: number }> }[] = [
    { id: 'vandaag', label: 'Vandaag', icon: Sun },
    { id: 'week', label: 'Week', icon: CalendarDays },
    { id: 'mariluna', label: 'Mariluna', icon: Briefcase },
    { id: 'prive', label: 'Privé', icon: Heart },
  ];

  return (
    <div className="mx-auto max-w-2xl space-y-5 pb-24" id="sketch-view">
      <div className="rounded-3xl border border-[var(--accent-secondary)]/60 bg-[var(--surface-1)] p-5">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--accent-secondary)]">Schets · nog niet echt</p>
        <h1 className="mt-1 font-serif text-2xl text-[var(--text-primary)]">Zo zou je nieuwe Alchemy eruitzien</h1>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">Vier plekken in plaats van tien. Jarvis kiest, jij zegt ok. Kijk rustig rond: hier wordt niets bewaard. Wat in een gestreept kadertje staat, is uitleg bij de schets.</p>
      </div>

      <nav className="sticky top-16 z-30 grid grid-cols-4 gap-1 rounded-2xl border border-[var(--border-subtle)] bg-[#1C191E]/95 p-1 backdrop-blur" aria-label="Schets schermen">
        {tabs.map((t) => (
          <button key={t.id} type="button" onClick={() => setScreen(t.id)} className={`sketch-tab flex flex-col items-center gap-0.5 rounded-xl py-2 text-[11px] font-medium cursor-pointer ${screen === t.id ? 'bg-[var(--surface-raised)] text-[var(--text-primary)]' : 'text-[var(--text-muted)]'}`}>
            <t.icon size={16} />{t.label}
          </button>
        ))}
      </nav>

      {screen === 'vandaag' && (
        <div className="space-y-4" id="sketch-vandaag">
          <Note>Het enige scherm dat je elke dag nodig hebt. Alles van Privé en Mariluna samen, elk in zijn eigen kleur.</Note>
          <Card>
            <p className="font-serif text-xl text-[var(--text-primary)]">Goeiemorgen Patz</p>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              {todayTasks.length === 0 ? 'Niks gepland vandaag. Water, eten, en verder mag je gewoon zijn.' : `Vandaag ${todayTasks.length === 1 ? 'één ding' : `${todayTasks.length} dingen`}, verder je water. Rustig aan.`}
            </p>
            <div className="mt-4">
              <p className="text-xs text-[var(--text-muted)]">Hoe voel je je? (je check-in, één tik)</p>
              <div className="mt-2 flex gap-2">
                {['😩', '😕', '😐', '🙂', '✨'].map((e, i) => (
                  <button key={e} type="button" onClick={() => setCheckin(i)} className={`rounded-xl border px-3 py-2 text-lg cursor-pointer ${checkin === i ? 'border-[var(--accent-secondary)] bg-[var(--surface-2)]' : 'border-[var(--border-subtle)]'}`}>{e}</button>
                ))}
              </div>
              {checkin !== null && <p className="mt-2 text-xs text-[var(--text-secondary)]">{checkin <= 1 ? 'Oké, dan doen we vandaag alleen het hoognodige. Jarvis schuift de rest zelf op.' : 'Fijn. Je dag blijft zoals gepland.'}</p>}
            </div>
          </Card>

          <Card>
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--accent-secondary)]"><Sparkles size={16} />Jarvis kiest voor jou</div>
            <Note>Tegen keuzestress: je krijgt nooit een lijst om uit te kiezen. Eén voorstel, en wil je toch iets anders, dan krijg je er nog één.</Note>
            {suggestion ? (
              <div className="mt-3 space-y-3">
                <p className="text-sm text-[var(--text-primary)]">Begin met: <span className="font-medium">{suggestion.title}</span>{suggestion.time ? ` (${suggestion.time})` : ''}</p>
                {okd ? <p className="text-xs text-[#7FA88F]">✓ Top. Daarna zegt Jarvis wat volgt.</p> : (
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setOkd(true)} className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-secondary)] px-4 py-1.5 text-xs font-semibold text-[#1E1B1F] cursor-pointer"><Check size={14} /> Ok</button>
                    {todayTasks.length > 1 && <button type="button" onClick={() => setAltIndex((i) => i + 1)} className="sketch-other inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-4 py-1.5 text-xs text-[var(--text-secondary)] cursor-pointer"><Shuffle size={14} /> Iets anders</button>}
                  </div>
                )}
              </div>
            ) : <p className="mt-3 text-sm text-[var(--text-secondary)]">Niets te kiezen vandaag. Geniet ervan.</p>}
          </Card>

          <Card>
            <div className="text-sm font-semibold text-[var(--accent-secondary)]">Je dag</div>
            {todayItems.length === 0 ? <p className="mt-2 text-sm text-[var(--text-muted)]">Een lege dag.</p> : (
              <ul className="mt-3 space-y-2" id="sketch-day">
                {todayItems.map((i) => (
                  <li key={i.key} className="flex items-center gap-3 text-sm">
                    <span className="w-11 shrink-0 font-mono text-xs text-[var(--text-secondary)]">{i.time || '—'}</span>
                    <span className={`h-2 w-2 shrink-0 rounded-full ${dot(i.realm)}`} />
                    {i.kind === 'taak' ? <Circle size={16} className="shrink-0 text-[var(--text-muted)]" /> : <CalendarDays size={16} className="shrink-0 text-[var(--text-muted)]" />}
                    <span className="min-w-0 flex-1 truncate">{i.title}</span>
                    {i.kind === 'taak' && <span className="shrink-0 text-[11px] text-[var(--text-muted)]">Schuif op</span>}
                  </li>
                ))}
              </ul>
            )}
            <Note>Wat vandaag niet lukt, schuift vanzelf naar een goede dag. Geen lijst "van eerder" meer.</Note>
          </Card>

          <div className="grid grid-cols-2 gap-3">
            <Card className="!p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--accent-secondary)]"><Droplet size={16} />Water</div>
              <p className="mt-2 font-serif text-2xl">{body?.waterBottles ?? 0}<span className="text-sm text-[var(--text-muted)]"> / {body?.waterTarget ?? 3} flessen</span></p>
              <p className="mt-1 text-[11px] text-[var(--text-muted)]">Eén tik = één fles</p>
            </Card>
            <Card className="!p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--accent-secondary)]"><Utensils size={16} />Eten</div>
              <p className="mt-2 font-serif text-2xl">{Math.round(body?.kcal ?? 0)}<span className="text-sm text-[var(--text-muted)]"> kcal</span></p>
              <p className="mt-1 text-[11px] text-[var(--text-muted)]">Tik en zeg wat je at</p>
            </Card>
          </div>
        </div>
      )}

      {screen === 'week' && (
        <div className="space-y-4" id="sketch-week">
          <Note>Je planning en je agenda samen. Zondagavond ligt je nieuwe week vanzelf klaar, na je terugblik. Jij zegt alleen ok.</Note>
          <Card>
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold text-[var(--accent-secondary)]">Je week</div>
              <span className="rounded-full bg-[var(--accent-secondary)] px-3 py-1 text-xs font-semibold text-[#1E1B1F]">Ok, zo is het goed</span>
            </div>
            <div className="mt-4 space-y-4">
              {Array.from({ length: 7 }, (_, i) => addDays(today, i)).map((d) => {
                const items = itemsFor(d);
                return (
                  <div key={d}>
                    <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">{dayLabel(d, today)}</h4>
                    {items.length === 0 ? <p className="mt-1 text-xs text-[var(--text-muted)]">Vrij</p> : (
                      <ul className="mt-1 space-y-1">
                        {items.map((i) => (
                          <li key={i.key} className="flex items-center gap-2 text-sm">
                            <span className={`h-2 w-2 shrink-0 rounded-full ${dot(i.realm)}`} />
                            <span className="w-11 shrink-0 font-mono text-xs text-[var(--text-secondary)]">{i.time || '—'}</span>
                            <span className="min-w-0 flex-1 truncate">{i.title}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>
          <Note>De losse tabbladen "Taken" en "Agenda" gaan op in dit ene scherm.</Note>
        </div>
      )}

      {screen === 'mariluna' && (
        <div className="space-y-4" id="sketch-mariluna">
          <Note>Een opbergkast, geen werkplek. Wat je moet doen, komt vanzelf op Vandaag. Hier ga je heen om iets toe te voegen of op te zoeken.</Note>
          <Card>
            <div className="text-sm font-semibold text-[#D7B9C5]">Projecten</div>
            {nowProjects.length === 0 ? <p className="mt-2 text-sm text-[var(--text-muted)]">Nog geen projecten.</p> : (
              <ul className="mt-3 space-y-3">
                {nowProjects.map((p) => { const pr = projectProgress(p, tasks); return (
                  <li key={p.id}>
                    <div className="flex justify-between text-sm"><span>{p.title}</span><span className="font-semibold">{pr.percent}%</span></div>
                    <div className="mt-1 h-2 rounded-full bg-[var(--surface-2)]"><div className="h-full rounded-full bg-[#B07AA1]" style={{ width: `${pr.percent}%` }} /></div>
                    {pr.nextStep && <p className="mt-1 text-xs text-[var(--text-secondary)]">Volgende stap: {pr.nextStep.title}</p>}
                  </li>
                ); })}
              </ul>
            )}
          </Card>
          <div className="grid grid-cols-3 gap-3 text-center text-sm">
            <Card className="!p-4">Braindump<p className="mt-1 font-serif text-xl">{marilunaIdeas.length}</p></Card>
            <Card className="!p-4">Kompas<p className="mt-1 text-xs text-[var(--text-muted)]">wie je bent</p></Card>
            <Card className="!p-4">Aanbod & energie</Card>
          </div>
          <Card>
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-secondary)]"><Archive size={16} />Wat weggaat (je gegevens blijven bewaard)</div>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-[var(--text-secondary)]">
              <li>Weekkeuze, losse doelen en dubbele lijstjes: er blijft één manier. Een idee met een ster wordt een project, en Jarvis maakt de stappen.</li>
              <li>De contentplanner wordt een onderdeel van een project, als je het nodig hebt.</li>
            </ul>
          </Card>
        </div>
      )}

      {screen === 'prive' && (
        <div className="space-y-4" id="sketch-prive">
          <Note>Water, eten en je check-in staan elke dag op Vandaag. Hier bewaar je de rest.</Note>
          <Card>
            <div className="text-sm font-semibold text-[#B8D1C7]">Elke dag (staat op Vandaag)</div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center text-sm">
              <div className="rounded-2xl bg-[var(--surface-2)] p-3"><Droplet size={18} className="mx-auto" />Water</div>
              <div className="rounded-2xl bg-[var(--surface-2)] p-3"><Utensils size={18} className="mx-auto" />Eten</div>
              <div className="rounded-2xl bg-[var(--surface-2)] p-3"><Sun size={18} className="mx-auto" />Check-in</div>
            </div>
          </Card>
          <Card>
            <div className="text-sm font-semibold text-[#B8D1C7]">Ook hier, als je zin hebt</div>
            <ul className="mt-3 space-y-2 text-sm">
              {['Bewegen', 'Gewicht', 'Stijl en kledingcheck', 'Ritme', 'Dagritueel en kaart'].map((x) => (
                <li key={x} className="flex items-center justify-between rounded-xl bg-[var(--surface-2)] px-3 py-2">{x}<ArrowRight size={14} className="text-[var(--text-muted)]" /></li>
              ))}
            </ul>
            <Note>Je wil alles kunnen gebruiken. Dus het blijft er allemaal, maar Jarvis stelt je af en toe er één voor (bv. "zin in 20 min wandelen vandaag?"), nooit alles tegelijk.</Note>
          </Card>
        </div>
      )}

      <Card>
        <p className="text-sm text-[var(--text-primary)]">Wat vind je ervan?</p>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">Zeg het gewoon in de chat met Claude: "ja, zo", of wat anders moet. Daarna bouw ik het in één keer goed.</p>
      </Card>
    </div>
  );
};
