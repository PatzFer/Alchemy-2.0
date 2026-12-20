import { getCycleCertainty, usesCyclePhases } from './cycleInsights';
import { CyclePhase, CycleProfile, DailyCheckIn, EnergyLevel } from '../types';

export interface CalculatedCycleStatus {
  cycleDay: number;
  totalCycleLength: number;
  estimatedPhase: CyclePhase;
  activePhase: CyclePhase; // Either user override or estimated
  isOverridden: boolean;
  phaseConfidence: 'User-Confirmed' | 'Estimated Model';
  nextPeriodDate: string;
  daysUntilNextPeriod: number;
  phaseProgressPercent: number;
  cycleProgressPercent: number;
  nextPhase: {
    phase: CyclePhase;
    daysUntil: number;
  };
}

export interface PhaseEducationalDetails {
  title: string;
  subheading: string;
  generalExperiences: string[];
  contextualTone: string;
  planningGuidance: string[];
  nourishmentNuance: string;
  suggestedFocus: string;
  gentleCaveat: string;
}

export const PHASE_DETAILS: Record<CyclePhase, PhaseEducationalDetails> = {
  menstrual: {
    title: 'Menstruatiefase',
    subheading: 'Innerlijke winter · rust en aarding',
    generalExperiences: [
      'Je kunt minder lichamelijke energie hebben en meer behoefte aan rust.',
      'Je intuïtie kan helderder zijn; stille reflectie voelt vaak natuurlijk.',
      'Eetlust en comfort wisselen; lichte krampen of gevoeligheid voor prikkels komen voor.',
    ],
    contextualTone: 'Rustig, geduldig, herstellend',
    planningGuidance: [
      'Bewaak je eindtijd van 16:30 extra goed.',
      'Hou het bij 1–2 belangrijke taken per dag en laat ruimte tussen afspraken.',
      'Goed voor terugblikken, journalen en rustig afwegen, niet voor haastwerk.',
    ],
    nourishmentNuance: 'Warme bouillons rijk aan mineralen, voldoende drinken, aardend eten.',
    suggestedFocus: 'Reflecteer, laat overbodige dingen los en rust zonder schuldgevoel.',
    gentleCaveat:
      'Algemeen patroon; je energie hangt ook af van slaap, stress en werkdruk.',
  },
  follicular: {
    title: 'Folliculaire fase',
    subheading: 'Innerlijke lente · nieuwe energie',
    generalExperiences: [
      'Energie en nieuwsgierigheid nemen vaak toe naarmate oestrogeen stijgt.',
      'Je kunt nieuwe motivatie voelen en zin om iets nieuws te beginnen.',
      'Een fijne periode om ideeën te bedenken en grote lijnen uit te zetten.',
    ],
    contextualTone: 'Nieuwsgierig, onderzoekend, open',
    planningGuidance: [
      'Geschikt om te brainstormen over nieuwe content en plannen.',
      'Goed moment om projecten te starten en iets nieuws te leren.',
      'Zet haalbare stappen uit zolang je energie hebt, zonder je volgende weken vol te plannen.',
    ],
    nourishmentNuance: 'Lichte eiwitten (vis, ei, kip), gegaarde groenten in soep of saus, witte rijst of pasta voor stabiele energie.',
    suggestedFocus: 'Begin met nieuwe ideeën, brainstorm en plan.',
    gentleCaveat:
      'Meer energie komt vaak voor, maar is geen verplichting. Werk in je eigen tempo.',
  },
  ovulatory: {
    title: 'Ovulatiefase',
    subheading: 'Innerlijke zomer · uitstraling',
    generalExperiences: [
      'Praten, contact maken en samenwerken gaan vaak vlot.',
      'Je kunt meer zin hebben om naar buiten te treden of ideeën te presenteren.',
      'Uithouding en zelfvertrouwen voelen vaak sterker.',
    ],
    contextualTone: 'Welbespraakt, verbindend, stralend',
    planningGuidance: [
      'Fijn voor klantgesprekken, workshops, opnames of presentaties.',
      'Gebruik je uitstraling voor zichtbare content en netwerken.',
      'Drink voldoende en plan pauzes, zodat je niet leegloopt.',
    ],
    nourishmentNuance: 'Lichte, voedzame maaltijden met vis of ei, verkoelende kruiden, groenten in een soep of saus.',
    suggestedFocus: 'Naar buiten communiceren, klanten begeleiden en belangrijke gesprekken.',
    gentleCaveat:
      'Sociaal zijn is geen verplichting. Doe wat echt bij je past.',
  },
  luteal: {
    title: 'Luteale fase',
    subheading: 'Innerlijke herfst · afronden en verfijnen',
    generalExperiences: [
      'Door stijgend progesteron kun je meer trek hebben of een trager tempo.',
      'Vaste routines, een rustige werkplek en minder prikkels voelen fijner.',
      'Je oog voor detail is scherp: goed om dingen na te kijken en af te ronden.',
    ],
    contextualTone: 'Kritisch, nauwkeurig, gestructureerd',
    planningGuidance: [
      'Goede fase om te herwerken, na te lezen, op te ruimen en af te ronden.',
      'Maak eerst af wat loopt, in plaats van vijf nieuwe projecten te starten.',
      'Plan meer pauzes en vermijd veel sociale afspraken na elkaar als je gevoelig bent.',
    ],
    nourishmentNuance: 'Warme stoofpotjes en ovenschotels, zoete aardappel, cacao met magnesium, genoeg eiwit.',
    suggestedFocus: 'Verfijn, werk af en maak ruimte voor rust.',
    gentleCaveat:
      'Je energie kan per dag wisselen. Voel je minder, maak je dag eenvoudiger.',
  },
};

export function hasValidCycleAnchor(profile: CycleProfile, currentDateStr?: string): boolean {
  const startDate = profile.lastPeriodStartDate || '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return false;
  const parsedStart = new Date(`${startDate}T00:00:00`);
  if (!Number.isFinite(parsedStart.getTime())) return false;
  const normalizedStart = `${parsedStart.getFullYear()}-${String(parsedStart.getMonth() + 1).padStart(2, '0')}-${String(parsedStart.getDate()).padStart(2, '0')}`;
  if (normalizedStart !== startDate) return false;
  const target = currentDateStr || (() => {
    const date = new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  })();
  return startDate <= target;
}

/**
 * Calculates current cycle status with estimated vs user-confirmed status.
 */
function parseDateOnlyUtc(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function formatDateOnlyUtc(value: Date): string {
  return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, '0')}-${String(value.getUTCDate()).padStart(2, '0')}`;
}

export function calculateCycleStatus(profile: CycleProfile, currentDateStr?: string): CalculatedCycleStatus {
  // Date-only cycle anchors are calendar dates, not instants. Keep arithmetic in
  // UTC so local DST changes and timezone offsets cannot shift the predicted day.
  const targetDate = currentDateStr
    ? parseDateOnlyUtc(currentDateStr)
    : (() => { const now = new Date(); return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())); })();
  const startDate = parseDateOnlyUtc(profile.lastPeriodStartDate);

  // Calculate day difference (normalizing to midnight UTC)
  const diffTime = targetDate.getTime() - startDate.getTime();
  const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

  const cycleLen = Math.max(21, Math.min(45, profile.averageCycleLength || 28));
  const periodLen = Math.max(2, Math.min(10, profile.averagePeriodLength || 5));

  // Current cycle day in range [1, cycleLen]
  let cycleDay = 1;
  if (diffDays >= 0) {
    cycleDay = (diffDays % cycleLen) + 1;
  } else {
    // Target date before logged start
    cycleDay = 1;
  }

  // Phase calculation based on standard physiological intervals scaled to cycle length
  // Ovulation typically occurs ~14 days before the end of the cycle (luteal phase is relatively fixed at ~14 days)
  const ovulationDay = Math.max(periodLen + 3, cycleLen - 14);
  const follicularEnd = ovulationDay - 2;
  const ovulatoryEnd = ovulationDay + 1;

  let estimatedPhase: CyclePhase = 'follicular';
  if (cycleDay <= periodLen) {
    estimatedPhase = 'menstrual';
  } else if (cycleDay <= follicularEnd) {
    estimatedPhase = 'follicular';
  } else if (cycleDay <= ovulatoryEnd) {
    estimatedPhase = 'ovulatory';
  } else {
    estimatedPhase = 'luteal';
  }

  // Without a trustworthy natural cycle there is no honest ovulation estimate.
  const noOvulation = !getCycleCertainty(profile).showOvulation;
  if (noOvulation && estimatedPhase === 'ovulatory') {
    estimatedPhase = cycleDay <= ovulationDay ? 'follicular' : 'luteal';
  }

  const activePhase = profile.overridePhase || estimatedPhase;
  const isOverridden = !!profile.overridePhase;

  // Next Period calculation
  const daysUntilNext = cycleLen - cycleDay + 1;
  const nextPeriodDateObj = new Date(targetDate);
  nextPeriodDateObj.setUTCDate(nextPeriodDateObj.getUTCDate() + daysUntilNext);
  const nextPeriodDate = formatDateOnlyUtc(nextPeriodDateObj);

  // Cycle progress
  const cycleProgressPercent = Math.min(100, Math.round((cycleDay / cycleLen) * 100));

  // Next phase & phase progress
  let phaseProgressPercent = 50;
  let nextPhaseName: CyclePhase = 'follicular';
  let daysUntilNextPhase = 1;

  if (activePhase === 'menstrual') {
    phaseProgressPercent = Math.round((cycleDay / periodLen) * 100);
    nextPhaseName = 'follicular';
    daysUntilNextPhase = Math.max(1, periodLen - cycleDay + 1);
  } else if (activePhase === 'follicular') {
    const dur = follicularEnd - periodLen;
    const progress = cycleDay - periodLen;
    phaseProgressPercent = Math.round((progress / dur) * 100);
    nextPhaseName = noOvulation ? 'luteal' : 'ovulatory';
    daysUntilNextPhase = Math.max(1, (noOvulation ? ovulationDay : follicularEnd) - cycleDay + 1);
  } else if (activePhase === 'ovulatory') {
    const dur = ovulatoryEnd - follicularEnd;
    const progress = cycleDay - follicularEnd;
    phaseProgressPercent = Math.round((progress / dur) * 100);
    nextPhaseName = 'luteal';
    daysUntilNextPhase = Math.max(1, ovulatoryEnd - cycleDay + 1);
  } else {
    const dur = cycleLen - ovulatoryEnd;
    const progress = cycleDay - ovulatoryEnd;
    phaseProgressPercent = Math.round((progress / dur) * 100);
    nextPhaseName = 'menstrual';
    daysUntilNextPhase = Math.max(1, cycleLen - cycleDay + 1);
  }

  return {
    cycleDay,
    totalCycleLength: cycleLen,
    estimatedPhase,
    activePhase,
    isOverridden,
    // A logged period start anchors the estimate; it does not confirm today's phase.
    // Only an explicit user override is a user-confirmed phase.
    phaseConfidence: profile.overridePhase ? 'User-Confirmed' : 'Estimated Model',
    nextPeriodDate,
    daysUntilNextPeriod: daysUntilNext,
    phaseProgressPercent: Math.min(100, Math.max(5, phaseProgressPercent)),
    cycleProgressPercent,
    nextPhase: {
      phase: nextPhaseName,
      daysUntil: daysUntilNextPhase,
    },
  };
}

export interface WeeklyCycleInsight {
  headline: string;
  estimatedPhase: CyclePhase;
  phaseLabel: string;
  whatYouMightNotice: string;
  whatCouldBeUseful: string;
  whatToPrioritize: string;
  whatToAvoid: string;
  practicalSuggestions: string[];
}

/**
 * Generates the concise "Your Week" Cycle Insight section.
 */
export function getWeeklyCycleInsight(status: CalculatedCycleStatus): WeeklyCycleInsight {
  const phase = status.activePhase;

  switch (phase) {
    case 'menstrual':
      return {
        headline: 'Menstruatiefase · herstel',
        estimatedPhase: 'menstrual',
        phaseLabel: 'Menstruatiefase',
        whatYouMightNotice:
          'Minder uithouding, af en toe moe, behoefte aan rust en minder afspraken.',
        whatCouldBeUseful:
          'Je eindtijd van 16:30 bewaken, rustige avonden en een trage start in de ochtend.',
        whatToPrioritize:
          'Alleen het belangrijkste (1–2 per dag), terugblikken en zachte beweging.',
        whatToAvoid:
          'Presentaties na elkaar, moeilijke onderhandelingen of krappe deadlines.',
        practicalSuggestions: [
          'Plan 15 minuten ruimte voor en na een klantsessie.',
          'Zet een warme kruidenthee en hou vrijdagavond vrij voor rust.',
        ],
      };

    case 'follicular':
      return {
        headline: 'Folliculaire fase · creatieve energie',
        estimatedPhase: 'follicular',
        phaseLabel: 'Folliculaire fase',
        whatYouMightNotice:
          'Meer helderheid, nieuwsgierigheid en zin om nieuwe ideeën uit te werken.',
        whatCouldBeUseful:
          'Belangrijke projecten starten, je contentplanning uitzetten en focusblokken plannen.',
        whatToPrioritize:
          'Brainstormen, nieuwe teksten of aanbod schrijven en nieuwe ideeën verkennen.',
        whatToAvoid:
          'Uit enthousiasme te veel langlopende verplichtingen aangaan.',
        practicalSuggestions: [
          'Reserveer een ochtendblok van 90 minuten om content te schrijven.',
          'Brainstorm tijdens een wandeling.',
        ],
      };

    case 'ovulatory':
      return {
        headline: 'Ovulatiefase · zichtbaar zijn',
        estimatedPhase: 'ovulatory',
        phaseLabel: 'Ovulatiefase',
        whatYouMightNotice:
          'Meer zelfvertrouwen in communicatie en zin in contact.',
        whatCouldBeUseful:
          'Workshops geven, klantgesprekken, audio of video opnemen en netwerken.',
        whatToPrioritize:
          'Belangrijke gesprekken, naar buiten communiceren en knopen doorhakken.',
        whatToAvoid:
          'Elk vrij uur volplannen omdat je nu veel energie hebt.',
        practicalSuggestions: [
          'Plan in deze periode je klantgesprekken.',
          'Neem spraakmemo’s of korte video’s op voor Mariluna.',
        ],
      };

    case 'luteal':
      return {
        headline: 'Luteale fase · afronden',
        estimatedPhase: 'luteal',
        phaseLabel: 'Luteale fase',
        whatYouMightNotice:
          'Scherp oog voor detail, meer trek en behoefte aan rust en structuur.',
        whatCouldBeUseful:
          'Mappen opruimen, teksten herwerken, facturen afronden en warm eten.',
        whatToPrioritize:
          'Afmaken wat loopt in plaats van nieuwe projecten te starten.',
        whatToAvoid:
          'Te veel prikkels, drukke bijeenkomsten of te streng zijn voor jezelf.',
        practicalSuggestions: [
          'Lees je teksten en nieuwsbrief rustig na en verfijn ze.',
          'Hou voedzame, warme snacks bij de hand en bewaak je slaap.',
        ],
      };
  }
}

/**
 * Synthesizes Cycle Intelligence with User-Reported Energy.
 * CRITICAL RULE: User's reported energy ALWAYS takes precedence over cycle predictions.
 */
export function synthesizeEnergyAndCycleGuidance(
  status: CalculatedCycleStatus,
  todayCheckIn?: DailyCheckIn
): {
  headline: string;
  guidanceText: string;
  recommendedTaskCap: number;
  bufferMinutes: number;
  energySource: 'User-Reported' | 'Cycle Baseline';
} {
  if (todayCheckIn && todayCheckIn.energy) {
    const energy = todayCheckIn.energy;
    switch (energy) {
      case 'very_low':
        return {
          headline: 'Spaar je energie (jij: heel laag)',
          guidanceText:
            'Je energie is vandaag heel laag. Dat gaat voor op de cyclusinschatting. Schuif wat niet dringend is op, stop om 16:30 en rust.',
          recommendedTaskCap: 1,
          bufferMinutes: 25,
          energySource: 'User-Reported',
        };
      case 'low':
        return {
          headline: 'Rustig aan (jij: laag)',
          guidanceText:
            'Je energie is laag. Kies 1 of 2 belangrijke dingen en zeg vandaag vaker nee.',
          recommendedTaskCap: 2,
          bufferMinutes: 20,
          energySource: 'User-Reported',
        };
      case 'normal':
        return {
          headline: 'Gewoon tempo (jij: normaal)',
          guidanceText:
            'Stabiele energie. Werk je planning af en hou rustige pauzes.',
          recommendedTaskCap: 3,
          bufferMinutes: 15,
          energySource: 'User-Reported',
        };
      case 'good':
      case 'high':
        return {
          headline: 'Veel energie (jij: hoog)',
          guidanceText:
            'Veel energie vandaag. Goed voor belangrijk werk, maar hou je avond vrij voor jezelf.',
          recommendedTaskCap: 4,
          bufferMinutes: 10,
          energySource: 'User-Reported',
        };
    }
  }

  // Fallback to gentle cycle-phase suggestion
  switch (status.activePhase) {
    case 'menstrual':
      return {
        headline: 'Herstellend tempo (geschat: menstruatie)',
        guidanceText:
          'Geschatte menstruatiefase: een rustige dag met 1–2 belangrijke punten en veel ruimte.',
        recommendedTaskCap: 2,
        bufferMinutes: 20,
        energySource: 'Cycle Baseline',
      };
    case 'follicular':
      return {
        headline: 'Nieuwe energie (geschat: folliculair)',
        guidanceText:
          'Geschatte folliculaire fase: fijn om ideeën uit te werken en projecten te starten.',
        recommendedTaskCap: 3,
        bufferMinutes: 15,
        energySource: 'Cycle Baseline',
      };
    case 'ovulatory':
      return {
        headline: 'Zichtbaar zijn (geschat: ovulatie)',
        guidanceText:
          'Geschatte ovulatiefase: goed voor communicatie, klantsessies en zichtbaar werk.',
        recommendedTaskCap: 3,
        bufferMinutes: 15,
        energySource: 'Cycle Baseline',
      };
    case 'luteal':
      return {
        headline: 'Rustig afronden (geschat: luteaal)',
        guidanceText:
          'Geschatte luteale fase: goed om af te ronden, op te ruimen en niet te veel aan te nemen.',
        recommendedTaskCap: 2,
        bufferMinutes: 20,
        energySource: 'Cycle Baseline',
      };
  }
}

/**
 * The only cycle information Mariluna may see: phase name and a short focus,
 * and only when the owner explicitly opted in. Never dates, notes or check-ins.
 */
export function getMarilunaCycleHint(
  profile: CycleProfile | undefined,
  currentDateStr?: string
): { title: string; focus: string } | undefined {
  if (!profile || profile.shareWithMariluna !== true || !profile.trackingEnabled) return undefined;
  // Without a natural cycle there are no phases to plan around.
  if (!usesCyclePhases(profile)) return undefined;
  if (!hasValidCycleAnchor(profile, currentDateStr)) return undefined;
  const status = calculateCycleStatus(profile, currentDateStr);
  const details = PHASE_DETAILS[status.activePhase];
  return { title: details.title, focus: details.suggestedFocus };
}
