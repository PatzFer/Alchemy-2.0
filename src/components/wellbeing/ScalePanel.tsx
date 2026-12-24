import React, { useEffect, useRef, useState } from 'react';
import { Camera, FileSpreadsheet, PencilLine, Loader2, Scale, Check, ChevronDown } from 'lucide-react';
import type { ProgressLog } from '../../types';
import { SCALE_FIELDS, cleanScaleReading, importSummary, readingToProgressLog, scaleOverview, type ScaleReading } from '../../lib/scaleReading';
import { mergeRenphoProgressLogs, parseRenphoCsv } from '../../lib/renphoCsv';
import { HealthAiConsent, isHealthConsentError } from './HealthAiConsent';
import { requestScaleReading } from '../../lib/aiService';
import { resizeImageFile } from '../../lib/imageResize';
import { isCsvFile, takeSharedFiles } from '../../lib/shareInbox';
import { localDateKey } from '../meals/FoodDayPanel';
import { formatDateNl } from '../../lib/styleGuide';

interface Props {
  progressLogs: ProgressLog[];
  onUpdateLogs: (updater: (prev: ProgressLog[]) => ProgressLog[]) => void;
}

type Mode =
  | { kind: 'idle' }
  | { kind: 'busy'; text: string }
  | { kind: 'reading'; reading: ScaleReading; source: 'screenshot' | 'manual'; unsure?: string }
  | { kind: 'csv'; logs: ProgressLog[] };

const fieldInput = 'w-full rounded-xl bg-[var(--surface-2)] border border-[var(--border-subtle)] px-3 py-2 text-sm text-[var(--text-primary)]';

export const ScalePanel: React.FC<Props> = ({ progressLogs, onUpdateLogs }) => {
  const today = localDateKey();
  const [mode, setMode] = useState<Mode>({ kind: 'idle' });
  const [message, setMessage] = useState<string | null>(() => {
    try {
      const failed = sessionStorage.getItem('alchemy-share-failed') === '1';
      sessionStorage.removeItem('alchemy-share-failed');
      return failed
        ? 'Het delen lukte net niet. Open Alchemy één keer gewoon en probeer opnieuw, of kies hieronder je screenshot.'
        : null;
    } catch {
      return null;
    }
  });
  const [error, setError] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const imageRef = useRef<HTMLInputElement>(null);
  const csvRef = useRef<HTMLInputElement>(null);
  const overview = scaleOverview(progressLogs, today);

  const lastShot = useRef<File | null>(null);
  const readScreenshot = async (file: File) => {
    lastShot.current = file;
    setError(null);
    setMessage(null);
    setMode({ kind: 'busy', text: 'Jarvis leest je screenshot…' });
    try {
      const image = await resizeImageFile(file, 1400, 0.9, true);
      const raw = await requestScaleReading(image, today);
      const reading = cleanScaleReading(raw, today);
      if (!reading) throw new Error('Ik vond geen bruikbare cijfers op deze screenshot. Typ ze gerust zelf in.');
      setMode({ kind: 'reading', reading, source: 'screenshot', unsure: typeof raw.unsure === 'string' ? raw.unsure : undefined });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'De screenshot kon niet gelezen worden.');
      setMode({ kind: 'idle' });
    }
  };

  const readCsv = async (file: File) => {
    setError(null);
    setMessage(null);
    try {
      setMode({ kind: 'csv', logs: parseRenphoCsv(await file.text()) });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Dit bestand kon ik niet lezen.');
      setMode({ kind: 'idle' });
    }
  };

  const handleFile = (file?: File) => {
    if (!file) return;
    if (file.type.startsWith('image/')) readScreenshot(file);
    else if (isCsvFile(file)) readCsv(file);
    else setError('Dit soort bestand ken ik niet. Deel een screenshot van je weegschaal-app of het Renpho-exportbestand (.csv).');
  };

  // Gedeeld via "Delen → Alchemy"? Dan meteen verwerken.
  useEffect(() => {
    let cancelled = false;
    takeSharedFiles().then((files) => {
      if (cancelled || files.length === 0) return;
      handleFile(files.find((f) => f.type.startsWith('image/')) ?? files[0]);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = (reading: ScaleReading, source: 'screenshot' | 'manual') => {
    const clean = cleanScaleReading(reading, today);
    if (!clean) {
      setError('Vul minstens je gewicht (of één ander cijfer) in.');
      return;
    }
    onUpdateLogs((prev) => mergeRenphoProgressLogs(prev, [readingToProgressLog(clean, source)]));
    setMode({ kind: 'idle' });
    setError(null);
    setMessage(`Bewaard voor ${formatDateNl(clean.date)}. Goed bezig, gewoon blijven doen.`);
  };

  const importCsv = (logs: ProgressLog[]) => {
    const summary = importSummary(progressLogs, logs);
    onUpdateLogs((prev) => mergeRenphoProgressLogs(prev, logs));
    setMode({ kind: 'idle' });
    setMessage(`${summary.newCount} nieuwe dag${summary.newCount === 1 ? '' : 'en'} toegevoegd${summary.updatedCount ? `, ${summary.updatedCount} bijgewerkt` : ''}. Je eigen notities en metingen bleven staan.`);
  };

  const updateField = (key: keyof ScaleReading, value: string) => {
    if (mode.kind !== 'reading') return;
    const next: ScaleReading = { ...mode.reading };
    if (key === 'date') next.date = value;
    else {
      const n = value.trim() === '' ? undefined : Number(value.replace(',', '.'));
      (next as unknown as Record<string, number | undefined>)[key] = n !== undefined && Number.isFinite(n) ? n : undefined;
    }
    setMode({ ...mode, reading: next });
  };

  return (
    <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-4">
      <div className="flex items-start gap-3">
        <Scale className="w-5 h-5 text-[var(--accent-secondary)] shrink-0 mt-0.5" />
        <div className="space-y-1">
          <h3 className="font-serif text-lg text-[var(--text-primary)]">Weegschaal</h3>
          <p className="text-sm text-[var(--text-secondary)]">{overview.line}</p>
          {overview.latest?.composition?.bodyFatPercentage !== undefined && (
            <p className="text-[11px] text-[var(--text-muted)]">
              Vet {overview.latest.composition.bodyFatPercentage.toString().replace('.', ',')} %
              {overview.latest.composition.muscleMassPercentage !== undefined ? ` · spieren ${overview.latest.composition.muscleMassPercentage.toString().replace('.', ',')} %` : ''}
              {overview.latest.composition.hydrationPercentage !== undefined ? ` · vocht ${overview.latest.composition.hydrationPercentage.toString().replace('.', ',')} %` : ''}
            </p>
          )}
        </div>
      </div>

      <input ref={imageRef} type="file" accept="image/*" className="hidden" onChange={(e) => { handleFile(e.target.files?.[0]); e.target.value = ''; }} />
      <input ref={csvRef} type="file" accept=".csv,text/csv,text/comma-separated-values,application/vnd.ms-excel,text/plain" className="hidden" onChange={(e) => { handleFile(e.target.files?.[0]); e.target.value = ''; }} />

      {mode.kind === 'idle' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button type="button" onClick={() => imageRef.current?.click()} className="rounded-xl bg-[var(--accent-primary)] text-white px-4 py-3 text-sm font-medium inline-flex items-center justify-center gap-2 min-h-[44px]">
            <Camera className="w-4 h-4" /> Screenshot van je weegschaal
          </button>
          <button type="button" onClick={() => csvRef.current?.click()} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-2)] text-[var(--text-primary)] px-4 py-3 text-sm inline-flex items-center justify-center gap-2 min-h-[44px]">
            <FileSpreadsheet className="w-4 h-4 text-[var(--accent-secondary)]" /> Renpho-bestand
          </button>
          <button type="button" onClick={() => setMode({ kind: 'reading', reading: { date: today }, source: 'manual' })} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-2)] text-[var(--text-primary)] px-4 py-3 text-sm inline-flex items-center justify-center gap-2 min-h-[44px]">
            <PencilLine className="w-4 h-4 text-[var(--accent-secondary)]" /> Zelf intypen
          </button>
        </div>
      )}

      {mode.kind === 'busy' && (
        <p className="text-sm text-[var(--text-secondary)] inline-flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" /> {mode.text}
        </p>
      )}

      {mode.kind === 'reading' && (
        <div className="space-y-3 rounded-xl border border-[var(--accent-secondary)] p-4">
          <p className="text-sm text-[var(--text-primary)]">
            {mode.source === 'screenshot' ? 'Dit las ik op je screenshot. Klopt het? Pas gerust aan.' : 'Vul in wat je weet. Gewicht is genoeg.'}
          </p>
          {mode.unsure && <p className="text-[11px] text-[var(--text-muted)] italic">Niet goed leesbaar: {mode.unsure}</p>}
          <div className="grid grid-cols-2 gap-3">
            <label className="col-span-2 space-y-1">
              <span className="text-[11px] text-[var(--text-secondary)]">Datum</span>
              <input type="date" max={today} value={mode.reading.date} onChange={(e) => updateField('date', e.target.value)} className={fieldInput} />
            </label>
            {SCALE_FIELDS.map((f) => (
              <label key={f.key} className="space-y-1">
                <span className="text-[11px] text-[var(--text-secondary)]">{f.label}{f.unit ? ` (${f.unit})` : ''}</span>
                <input
                  type="number"
                  inputMode="decimal"
                  step={f.step}
                  min={f.min}
                  max={f.max}
                  value={mode.reading[f.key] ?? ''}
                  onChange={(e) => updateField(f.key, e.target.value)}
                  className={fieldInput}
                />
              </label>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => save(mode.reading, mode.source)} className="px-4 py-2 rounded-xl bg-[var(--accent-primary)] text-white text-xs font-medium inline-flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5" /> Opslaan
            </button>
            <button type="button" onClick={() => setMode({ kind: 'idle' })} className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
              Annuleren
            </button>
          </div>
        </div>
      )}

      {mode.kind === 'csv' && (() => {
        const s = importSummary(progressLogs, mode.logs);
        return (
          <div className="space-y-3 rounded-xl border border-[var(--accent-secondary)] p-4">
            <p className="text-sm text-[var(--text-primary)]">
              Gevonden: {s.total} meting{s.total === 1 ? '' : 'en'}
              {s.from && s.to ? ` van ${formatDateNl(s.from)} tot ${formatDateNl(s.to)}` : ''}.
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              {s.newCount} nieuw{s.updatedCount ? `, ${s.updatedCount} met nieuwere cijfers` : ''}. Je eigen notities en centimeter-metingen blijven gewoon staan.
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={s.newCount + s.updatedCount === 0} onClick={() => importCsv(mode.logs)} className="px-4 py-2 rounded-xl bg-[var(--accent-primary)] text-white text-xs font-medium disabled:opacity-60">
                {s.newCount + s.updatedCount === 0 ? 'Niets nieuws' : 'Importeren'}
              </button>
              <button type="button" onClick={() => setMode({ kind: 'idle' })} className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
                Annuleren
              </button>
            </div>
          </div>
        );
      })()}

      {error && (isHealthConsentError(error)
        ? <HealthAiConsent onAllowed={() => { setError(null); if (lastShot.current) readScreenshot(lastShot.current); }} />
        : <p className="text-sm text-rose-300">{error}</p>)}
      {message && <p role="status" className="text-sm text-emerald-300">{message}</p>}

      <div>
        <button type="button" onClick={() => setHelpOpen((v) => !v)} className="text-xs text-[var(--accent-secondary)] inline-flex items-center gap-1">
          <ChevronDown className={`w-3.5 h-3.5 transition ${helpOpen ? 'rotate-180' : ''}`} /> Zo gaat het het snelst
        </button>
        {helpOpen && (
          <div className="mt-2 space-y-2 text-xs text-[var(--text-secondary)] leading-relaxed">
            <p><span className="text-[var(--text-primary)] font-medium">Elke weging (aanrader):</span> stap op je weegschaal, open het scherm met je cijfers in de app (Renpho of Silvergear Fit, een lange screenshot mag) en neem een screenshot. Daarna: <span className="text-[var(--text-primary)]">Delen → Alchemy</span>. Alchemy opent hier en leest de cijfers. Jij checkt en drukt op Opslaan.</p>
            <p className="text-[var(--text-muted)]">Zie je Alchemy niet bij Delen? Dan staat de app nog niet op je beginscherm: open alchemy-2-0.onrender.com in Chrome → menu (⋮) → "App installeren". Of kies hier gewoon "Screenshot van je weegschaal".</p>
            <p><span className="text-[var(--text-primary)] font-medium">Alles in één keer (bv. je hele geschiedenis):</span> zoek in de Renpho-app naar "Gegevens exporteren" (meestal via je profiel of instellingen). Renpho maakt een bestand (.csv), vaak via mail. Deel dat bestand naar Alchemy of kies hier "Renpho-bestand".</p>
            <p className="text-[var(--text-muted)]">Je screenshot wordt niet bewaard, alleen de cijfers, en pas als jij op Opslaan drukt.</p>
          </div>
        )}
      </div>
    </section>
  );
};
