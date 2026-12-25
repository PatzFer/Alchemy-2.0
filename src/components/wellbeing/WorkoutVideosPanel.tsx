import React, { useState } from 'react';
import { ExternalLink, Plus, Trash2 } from 'lucide-react';
import type { MovementSession, SavedWorkoutVideo } from '../../types';
import { MOVE_KINDS, makeMovementEntry } from '../../lib/movementPlanner';
import { addVideo, cleanVideoUrl, fetchVideoTitle } from '../../lib/workoutVideos';

interface Props {
  videos: SavedWorkoutVideo[];
  today: string;
  onChange: (next: SavedWorkoutVideo[]) => void;
  onLog: (entry: MovementSession) => void;
}

const chip = (on: boolean) => `px-2.5 py-1 rounded-full border text-[11px] ${on ? 'bg-[#2C2825] text-white border-[#2C2825]' : 'bg-white border-[#DDD4C5] text-[#2C2825]'}`;

/** Je eigen workout-video's: openen met één tik, en met één tik noteren als gedaan. */
export const WorkoutVideosPanel: React.FC<Props> = ({ videos, today, onChange, onLog }) => {
  const [adding, setAdding] = useState(false);
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [minutes, setMinutes] = useState(20);
  const [kindId, setKindId] = useState('pilates');
  const [error, setError] = useState<string | null>(null);

  const onUrlBlur = async () => {
    const clean = cleanVideoUrl(url);
    if (!clean || title.trim()) return;
    const found = await fetchVideoTitle(clean);
    if (found) setTitle((t) => t || found);
  };

  const save = () => {
    const clean = cleanVideoUrl(url);
    if (!clean) { setError('Plak de link van de video (bv. van YouTube).'); return; }
    onChange(addVideo(videos, { title: title || 'Workout-video', url: clean, minutes, kindId }));
    setUrl(''); setTitle(''); setError(null); setAdding(false);
  };

  return (
    <section id="workout-videos" className="rounded-2xl border border-[#E5DDD0] bg-[#FCFAF6] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-sm font-medium text-[#2C2825]">Mijn workout-video's</h4>
        {!adding && (
          <button type="button" id="video-add-open" onClick={() => setAdding(true)} className="inline-flex items-center gap-1 text-[11px] text-[#8C7654] underline">
            <Plus className="h-3 w-3" /> Video bewaren
          </button>
        )}
      </div>

      {videos.length === 0 && !adding && (
        <p className="text-xs text-[#8A8175]">Volg je soms een video op YouTube? Bewaar hem hier. Dan vind je hem meteen terug, en noteer je hem met één tik.</p>
      )}

      {videos.map((v) => {
        const kind = MOVE_KINDS.find((k) => k.id === v.kindId) || MOVE_KINDS[MOVE_KINDS.length - 1];
        return (
          <div key={v.id} className="video-row flex flex-wrap items-center gap-2 rounded-xl border border-[#E8E2D6] bg-white p-2.5">
            <a href={v.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 inline-flex items-center gap-1.5 text-xs text-[#2C2825]">
              <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#8C7654]" />
              <span className="truncate">{kind.emoji} {v.title}</span>
              <span className="shrink-0 text-[#8A8175]">· {v.minutes} min</span>
            </a>
            <button type="button" className="video-done rounded-lg bg-[#2C2825] px-2.5 py-1.5 text-[11px] text-white"
              onClick={() => onLog(makeMovementEntry({ date: today, kind, minutes: v.minutes, title: v.title, notes: v.url }))}>
              Gedaan ✓
            </button>
            <button type="button" aria-label="Video weghalen" className="text-[#9E958B]"
              onClick={() => { if (window.confirm(`"${v.title}" weghalen uit je video's?`)) onChange(videos.filter((x) => x.id !== v.id)); }}>
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}

      {adding && (
        <div className="space-y-2 rounded-xl border border-[#E8E2D6] bg-white p-3 text-xs text-[#5C5346]">
          <input id="video-url" value={url} onChange={(e) => setUrl(e.target.value)} onBlur={onUrlBlur} placeholder="Plak hier de link (YouTube of andere)"
            className="w-full rounded-lg border border-[#DDD4C5] px-3 py-2 text-xs text-[#2C2825]" />
          <input id="video-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Naam (vult zichzelf in bij YouTube)"
            className="w-full rounded-lg border border-[#DDD4C5] px-3 py-2 text-xs text-[#2C2825]" />
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="w-16">Soort</span>
            {MOVE_KINDS.filter((k) => k.id !== 'walking' && k.id !== 'cycling' && k.id !== 'swimming').map((k) => (
              <button key={k.id} type="button" onClick={() => setKindId(k.id)} className={chip(kindId === k.id)}>{k.emoji} {k.label}</button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="w-16">Minuten</span>
            {[10, 15, 20, 30, 45, 60].map((m) => (
              <button key={m} type="button" onClick={() => setMinutes(m)} className={chip(minutes === m)}>{m}</button>
            ))}
          </div>
          {error && <p className="text-[#9A4B4B]">{error}</p>}
          <div className="flex gap-2">
            <button type="button" id="video-save" onClick={save} className="rounded-lg bg-[#2C2825] px-3 py-2 text-xs text-white">Bewaar video</button>
            <button type="button" onClick={() => { setAdding(false); setError(null); }} className="px-3 py-2 text-xs text-[#8A8175]">Annuleren</button>
          </div>
        </div>
      )}
    </section>
  );
};
