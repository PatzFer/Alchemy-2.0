import React, { useState } from 'react';
import { Compass, Sparkles, Lock, Check, X, RefreshCw } from 'lucide-react';
import type { MarilunaCompass, MarilunaCompassCard } from '../../types';
import {
  COMPASS_SESSIONS, COMPASS_QUESTIONS, MIN_ANSWERS_FOR_CARD,
  answeredCount, isSessionUnlocked, setAnswer, isAnswered,
} from '../../lib/marilunaCompass';
import { aiSpeakerLabel } from '../../lib/aiLabel';

interface Props {
  compass?: MarilunaCompass;
  onUpdate: (compass: MarilunaCompass) => void;
}

async function askJarvis(body: Record<string, unknown>): Promise<any> {
  const res = await fetch('/api/brain/compass', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(50_000),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(typeof data?.error === 'string' ? data.error : 'Jarvis is even niet bereikbaar. Probeer het zo nog eens.');
  return data;
}

const ListBlock: React.FC<{ title: string; items: string[]; onRemove: (i: number) => void; tone: 'wel' | 'niet' | 'grens' }> = ({ title, items, onRemove, tone }) => (
  <div>
    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8C7654] mb-1.5">{title}</p>
    {items.length === 0 ? <p className="text-xs text-[#7A7167] italic">Nog niets.</p> : (
      <ul className="space-y-1">
        {items.map((t, i) => (
          <li key={i} className="flex items-start gap-2 text-sm text-[#2C2825]">
            <span className={tone === 'niet' ? 'text-[#9E362A]' : tone === 'grens' ? 'text-[#8C7654]' : 'text-[#2E4F2C]'}>{tone === 'niet' ? '✕' : tone === 'grens' ? '◇' : '✓'}</span>
            <span className="flex-1">{t}</span>
            <button type="button" title="Weghalen" onClick={() => onRemove(i)} className="compass-remove p-0.5 text-[#9E958B] hover:text-[#9E362A] cursor-pointer"><X className="w-3.5 h-3.5" /></button>
          </li>
        ))}
      </ul>
    )}
  </div>
);

export const MarilunaCompassSection: React.FC<Props> = ({ compass, onUpdate }) => {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const count = answeredCount(compass);
  const card = compass?.card;

  const saveAnswer = (id: string) => {
    const text = drafts[id] ?? compass?.answers?.[id]?.text ?? '';
    onUpdate(setAnswer(compass, id, text));
    setDrafts((d) => { const n = { ...d }; delete n[id]; return n; });
  };

  const followUp = async (id: string) => {
    setError(null); setBusy(id);
    try {
      const data = await askJarvis({ mode: 'followup', questionId: id, answers: compass?.answers || {} });
      const base = compass || { answers: {} };
      onUpdate({ ...base, answers: { ...base.answers, [id]: { ...base.answers[id], followUp: data.question } } });
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(null); }
  };

  const makeCard = async () => {
    setError(null); setBusy('card');
    try {
      const data = await askJarvis({ mode: 'card', answers: compass?.answers || {} });
      const spokenBy = aiSpeakerLabel(data.provider, data.model, data.reserve === true);
      onUpdate({ ...(compass || { answers: {} }), card: { ...(data.card as MarilunaCompassCard), ...(spokenBy ? { spokenBy } : {}) } });
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(null); }
  };

  const editCard = (patch: Partial<MarilunaCompassCard>) => {
    if (!card || !compass) return;
    onUpdate({ ...compass, card: { ...card, ...patch } });
  };
  const removeFrom = (key: 'wel' | 'nietMeer' | 'grenzen') => (i: number) => card && editCard({ [key]: card[key].filter((_, j) => j !== i) } as Partial<MarilunaCompassCard>);

  return (
    <div className="space-y-5" id="mariluna-compass">
      <div className="rounded-2xl border border-[#E3DBCD] bg-[#FFFFFF] p-5">
        <div className="flex items-center gap-2 mb-1">
          <Compass className="w-5 h-5 text-[#8C7654]" />
          <h2 className="font-serif text-lg text-[#2C2825]">Kompas</h2>
        </div>
        <p className="text-sm text-[#5A524A]">Wie is Mariluna nu? Geen examen: schrijf zoals het in je opkomt. Je mag er rustig een paar weken over doen.</p>
        <p className="compass-progress text-xs text-[#7A7167] mt-2">{count} van {COMPASS_QUESTIONS.length} vragen beantwoord</p>
      </div>

      {card && (
        <div id="compass-card" className="rounded-2xl border-2 border-[#C5A880] bg-[#FBF7EF] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-serif text-base text-[#2C2825]">Mijn kompas</h3>
            <span className="text-[10px] text-[#7A7167]">{card.spokenBy ? `${card.spokenBy} · ` : ''}{card.createdAt}</span>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8C7654] mb-1">Waarom Mariluna</p>
            <textarea className="w-full text-sm text-[#2C2825] bg-transparent border border-transparent hover:border-[#E3DBCD] focus:border-[#C5A880] rounded-lg p-1.5" rows={2} key={`waarom-${card.createdAt}-${card.waarom}`} defaultValue={card.waarom} onBlur={(e) => e.target.value.trim() !== card.waarom && editCard({ waarom: e.target.value.trim() })} />
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8C7654] mb-1">Voor wie</p>
            <textarea className="w-full text-sm text-[#2C2825] bg-transparent border border-transparent hover:border-[#E3DBCD] focus:border-[#C5A880] rounded-lg p-1.5" rows={2} key={`voorwie-${card.createdAt}-${card.voorWie}`} defaultValue={card.voorWie} onBlur={(e) => e.target.value.trim() !== card.voorWie && editCard({ voorWie: e.target.value.trim() })} />
          </div>
          <ListBlock title="Wel" items={card.wel} onRemove={removeFrom('wel')} tone="wel" />
          <ListBlock title="Niet meer" items={card.nietMeer} onRemove={removeFrom('nietMeer')} tone="niet" />
          <ListBlock title="Mijn grenzen" items={card.grenzen} onRemove={removeFrom('grenzen')} tone="grens" />
          <p className="text-[11px] text-[#7A7167]">Jarvis legt je ideeën voortaan naast dit kompas. Klopt iets niet? Pas het aan of haal het weg.</p>
        </div>
      )}

      {COMPASS_SESSIONS.map((session, si) => {
        const unlocked = isSessionUnlocked(compass, si);
        const done = session.questions.every((q) => isAnswered(compass, q.id));
        return (
          <div key={session.id} className={`compass-session rounded-2xl border p-5 ${unlocked ? 'border-[#E3DBCD] bg-[#FFFFFF]' : 'border-dashed border-[#DCD3C4] bg-[#F8F5EE]'}`}>
            <div className="flex items-center gap-2">
              {done ? <Check className="w-4 h-4 text-[#2E4F2C]" /> : !unlocked ? <Lock className="w-4 h-4 text-[#9E958B]" /> : <span className="text-xs text-[#8C7654] font-semibold">{si + 1}</span>}
              <h3 className="font-serif text-base text-[#2C2825]">Ronde {si + 1}: {session.title}</h3>
            </div>
            {!unlocked ? (
              <p className="text-xs text-[#7A7167] mt-1">Gaat open als je ronde {si} af hebt.</p>
            ) : (
              <div className="mt-3 space-y-5">
                <p className="text-xs text-[#7A7167]">{session.intro}</p>
                {session.questions.map((q) => {
                  const saved = compass?.answers?.[q.id];
                  const value = drafts[q.id] ?? saved?.text ?? '';
                  const dirty = drafts[q.id] !== undefined && drafts[q.id] !== (saved?.text ?? '');
                  return (
                    <div key={q.id} className="space-y-1.5" data-question={q.id}>
                      <p className="text-sm font-medium text-[#2C2825]">{q.text}</p>
                      {q.hint && <p className="text-[11px] text-[#7A7167]">{q.hint}</p>}
                      <textarea
                        className="compass-answer w-full rounded-xl border border-[#DDD4C5] bg-[#FAF8F4] p-3 text-sm text-[#2C2825]"
                        rows={3}
                        placeholder="Schrijf maar…"
                        value={value}
                        onChange={(e) => setDrafts((d) => ({ ...d, [q.id]: e.target.value }))}
                        onBlur={() => dirty && saveAnswer(q.id)}
                      />
                      {saved?.followUp && (
                        <p className="compass-followup text-xs text-[#5A3548] bg-[#F4EFE6] rounded-lg p-2">Jarvis vraagt: {saved.followUp} <span className="text-[#7A7167]">(vul gerust je antwoord hierboven aan)</span></p>
                      )}
                      <div className="flex gap-2">
                        {dirty && <button type="button" onClick={() => saveAnswer(q.id)} className="compass-save rounded-lg bg-[#2C2825] text-[#FAF8F3] px-3 py-1.5 text-xs cursor-pointer">Bewaar</button>}
                        {saved?.text && !dirty && (
                          <button type="button" disabled={busy !== null} onClick={() => followUp(q.id)} className="compass-followup-btn flex items-center gap-1 rounded-lg border border-[#DDD4C5] px-3 py-1.5 text-xs text-[#554C42] hover:bg-[#F4EFE6] disabled:opacity-50 cursor-pointer">
                            <Sparkles className="w-3 h-3 text-[#C5A880]" /> {busy === q.id ? 'Jarvis denkt…' : 'Jarvis, vraag door'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}

      {error && <p role="alert" className="text-sm text-[#9E362A]">{error}</p>}

      <div className="rounded-2xl border border-[#E3DBCD] bg-[#FFFFFF] p-5 flex flex-col sm:flex-row sm:items-center gap-3">
        <p className="flex-1 text-sm text-[#5A524A]">
          {count < MIN_ANSWERS_FOR_CARD
            ? `Nog ${MIN_ANSWERS_FOR_CARD - count} ${MIN_ANSWERS_FOR_CARD - count === 1 ? 'antwoord' : 'antwoorden'}, dan kan Jarvis je kompaskaart maken.`
            : card ? 'Antwoorden aangepast? Laat Jarvis de kaart opnieuw maken.' : 'Genoeg antwoorden. Zal Jarvis er je kompaskaart van maken?'}
        </p>
        <button type="button" id="compass-make-card" disabled={count < MIN_ANSWERS_FOR_CARD || busy !== null} onClick={makeCard}
          className="flex items-center justify-center gap-2 rounded-xl bg-[#5A3548] text-white px-4 py-2 text-sm font-medium hover:bg-[#70445A] disabled:opacity-40 cursor-pointer">
          {card ? <RefreshCw className="w-4 h-4" /> : <Compass className="w-4 h-4" />}
          {busy === 'card' ? 'Jarvis maakt je kaart…' : card ? 'Kaart opnieuw maken' : 'Maak mijn kompaskaart'}
        </button>
      </div>
    </div>
  );
};
