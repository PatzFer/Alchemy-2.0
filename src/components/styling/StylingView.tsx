import React from 'react';
import { BookOpen, Camera, Palette, Shirt } from 'lucide-react';
import type { FoundationPersonalStyling, PersonalStyleState, WellbeingState } from '../../types';
import { useHistoryState } from '../../lib/useHistoryState';
import { DEFAULT_PERSONAL_STYLING } from '../../lib/foundationDefaults';
import { latestMeasurementOf, resolveShape, shapeNotice, colourCheckDue } from '../../lib/styleGuide';
import { latestWeightKg } from '../../lib/nutritionTargets';
import { localDateKey } from '../meals/FoodDayPanel';
import { StyleCheatSheet } from './StyleCheatSheet';
import { GarmentCheckPanel } from './GarmentCheckPanel';
import { ColourCheckPanel } from './ColourCheckPanel';
import { WardrobePanel } from './WardrobePanel';

type StylingTab = 'cheatsheet' | 'check' | 'wardrobe' | 'colours';

interface Props {
  personalStyle: PersonalStyleState;
  onUpdateStyle: (style: PersonalStyleState) => void;
  foundationStyling?: FoundationPersonalStyling;
  wellbeing?: WellbeingState;
  heightMeters?: number;
  fallbackWeightKg?: number;
  onOpenAssistantWithPrompt?: (prompt: string) => void;
}

export const StylingView: React.FC<Props> = ({ personalStyle, onUpdateStyle, foundationStyling, wellbeing, heightMeters, fallbackWeightKg, onOpenAssistantWithPrompt }) => {
  const [stored, setTab] = useHistoryState<StylingTab>('styling', 'cheatsheet');
  const tab: StylingTab = stored === 'check' || stored === 'colours' || stored === 'wardrobe' ? stored : 'cheatsheet';
  React.useEffect(() => {
    const onGoto = (e: Event) => {
      const sub = (e as CustomEvent<{ styling?: StylingTab }>).detail?.styling;
      if (sub) setTab(sub);
    };
    window.addEventListener('alchemy-goto', onGoto);
    return () => window.removeEventListener('alchemy-goto', onGoto);
  }, []);
  const styling = foundationStyling ?? DEFAULT_PERSONAL_STYLING;
  const today = localDateKey();
  const heightCm = Math.round(((heightMeters && heightMeters > 1 ? heightMeters : styling.heightMeters) || 1.57) * 100);
  const latest = latestMeasurementOf(wellbeing?.bodyMeasurementHistory);
  const weight = latestWeightKg(wellbeing?.progressLogs, fallbackWeightKg);
  const shape = resolveShape(personalStyle, latest, wellbeing?.progressLogs);
  const hasNotice = Boolean(shapeNotice(personalStyle, latest, weight, wellbeing?.progressLogs));
  const colourDue = colourCheckDue(personalStyle, today);

  const tabs: { id: StylingTab; label: string; icon: React.FC<{ className?: string }>; dot?: boolean }[] = [
    { id: 'cheatsheet', label: 'Spiekbrief', icon: BookOpen, dot: hasNotice },
    { id: 'check', label: 'Past dit bij mij?', icon: Camera },
    { id: 'wardrobe', label: 'Mijn kast', icon: Shirt },
    { id: 'colours', label: 'Kleurencheck', icon: Palette, dot: colourDue },
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-6 animate-fade-in">
      <div>
        <h1 className="text-3xl font-serif text-[var(--text-primary)] tracking-tight">Styling</h1>
        <p className="text-sm text-[var(--text-secondary)] mt-1 max-w-2xl leading-relaxed">
          Wat staat je goed, en waarom. Zodat je 's ochtends niet twijfelt en in de winkel weet waar je naar zoekt.
        </p>
      </div>

      <div className="flex items-center gap-1 border-b border-[var(--border-subtle)] overflow-x-auto no-scrollbar pb-px">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`relative flex items-center gap-2 px-4 py-3 text-xs font-medium whitespace-nowrap border-b-2 -mb-px transition ${
                active ? 'border-[var(--text-primary)] text-[var(--text-primary)] font-semibold' : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${active ? 'text-[var(--accent-secondary)]' : 'text-[var(--text-muted)]'}`} />
              {t.label}
              {t.dot && <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-primary)]" />}
            </button>
          );
        })}
      </div>

      {tab === 'cheatsheet' && (
        <StyleCheatSheet
          personalStyle={personalStyle}
          onUpdateStyle={onUpdateStyle}
          foundationStyling={styling}
          latestMeasurement={latest}
          progressLogs={wellbeing?.progressLogs}
          heightCm={heightCm}
          currentWeightKg={weight}
          today={today}
          onGoToColourCheck={() => setTab('colours')}
        />
      )}
      {tab === 'check' && (
        <GarmentCheckPanel
          personalStyle={personalStyle}
          onUpdateStyle={onUpdateStyle}
          foundationStyling={styling}
          shape={shape}
          heightCm={heightCm}
          today={today}
        />
      )}
      {tab === 'wardrobe' && (
        <WardrobePanel personalStyle={personalStyle} onUpdateStyle={onUpdateStyle} wellbeing={wellbeing} today={today} onAskJarvis={onOpenAssistantWithPrompt} />
      )}
      {tab === 'colours' && (
        <ColourCheckPanel personalStyle={personalStyle} onUpdateStyle={onUpdateStyle} today={today} onDone={() => setTab('cheatsheet')} />
      )}
    </div>
  );
};
