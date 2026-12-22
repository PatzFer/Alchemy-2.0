/**
 * Tarot: de 22 grote arcana, voor de kaart van de dag.
 * Nuchter geduid: een duwtje voor vandaag, geen voorspelling.
 */
export interface TarotCard {
  n: number; // 0–21
  roman: string;
  name: string;
  keyword: string;
  today: string;
  symbol: string;
  /** Twee kleuren voor het kaartje (boven, onder). */
  colors: [string, string];
}

export const TAROT: TarotCard[] = [
  { n: 0, roman: '0', name: 'De Dwaas', keyword: 'nieuw begin, vertrouwen', today: 'Begin gewoon, ook al weet je nog niet alles. Onhandig mag.', symbol: '🎒', colors: ['#E8C98A', '#7A5C3A'] },
  { n: 1, roman: 'I', name: 'De Magiër', keyword: 'kunnen, doen', today: 'Je hebt alles al wat je nodig hebt. Pak één ding vast en doe het.', symbol: '✦', colors: ['#D9A066', '#6B3A2A'] },
  { n: 2, roman: 'II', name: 'De Hogepriesteres', keyword: 'intuïtie, stilte', today: 'Luister naar je buikgevoel. Even stil zijn geeft het antwoord.', symbol: '☾', colors: ['#8FA3C7', '#2E3550'] },
  { n: 3, roman: 'III', name: 'De Keizerin', keyword: 'zorg, overvloed', today: 'Zorg goed voor jezelf, dan groeit de rest mee. Eet iets lekkers.', symbol: '🌾', colors: ['#B9C98A', '#4A5A2E'] },
  { n: 4, roman: 'IV', name: 'De Keizer', keyword: 'structuur, grenzen', today: 'Een beetje structuur geeft rust. Zet één grens, vriendelijk maar duidelijk.', symbol: '♜', colors: ['#C98A7A', '#5A2E2A'] },
  { n: 5, roman: 'V', name: 'De Hogepriester', keyword: 'leren, traditie', today: 'Leer iets van iemand die het al kan. Vragen is slim, niet zwak.', symbol: '🗝', colors: ['#C9B07A', '#5A4A2A'] },
  { n: 6, roman: 'VI', name: 'De Geliefden', keyword: 'keuze, verbinding', today: 'Kies wat bij je hart past, niet wat moet. En zeg iemand dat je hem of haar graag ziet.', symbol: '♡', colors: ['#E0A0B0', '#6A3045'] },
  { n: 7, roman: 'VII', name: 'De Zegewagen', keyword: 'vooruit, wilskracht', today: 'Focus. Eén richting, en dan doorrijden tot het af is.', symbol: '➶', colors: ['#A0B0D0', '#303A5A'] },
  { n: 8, roman: 'VIII', name: 'Kracht', keyword: 'zachte kracht', today: 'Zacht zijn is ook sterk zijn. Geduld met jezelf vandaag.', symbol: '∞', colors: ['#E0B870', '#6A4A20'] },
  { n: 9, roman: 'IX', name: 'De Kluizenaar', keyword: 'naar binnen, rust', today: 'Even je bubbel in. Minder mensen, meer jezelf. Dat is oké.', symbol: '🕯', colors: ['#9A9AB0', '#2E2E40'] },
  { n: 10, roman: 'X', name: 'Het Rad van Fortuin', keyword: 'kantelpunt', today: 'Het draait. Wat vastzat, komt in beweging. Beweeg mee.', symbol: '☸', colors: ['#D0A070', '#5A3A2A'] },
  { n: 11, roman: 'XI', name: 'Gerechtigheid', keyword: 'eerlijk, evenwicht', today: 'Eerlijk zijn, ook tegen jezelf. Wat is nu echt in balans?', symbol: '⚖', colors: ['#B0C0B0', '#3A4A3A'] },
  { n: 12, roman: 'XII', name: 'De Gehangene', keyword: 'anders kijken, pauze', today: 'Even stilstaan mag. Kijk er eens ondersteboven naar.', symbol: '⟲', colors: ['#90B0C0', '#2A4050'] },
  { n: 13, roman: 'XIII', name: 'De Dood', keyword: 'afsluiten, ruimte', today: 'Iets mag stoppen, zodat er ruimte komt. Laat één ding los.', symbol: '🦋', colors: ['#A090A8', '#302838'] },
  { n: 14, roman: 'XIV', name: 'Gematigdheid', keyword: 'balans, rustig aan', today: 'Niet alles of niets vandaag. Een beetje van alles is genoeg.', symbol: '⚱', colors: ['#A8C8C0', '#2E4A45'] },
  { n: 15, roman: 'XV', name: 'De Duivel', keyword: 'patronen, verleiding', today: 'Let op een oud patroon dat je energie kost. Je mag anders kiezen.', symbol: '⛓', colors: ['#B07070', '#3A1E1E'] },
  { n: 16, roman: 'XVI', name: 'De Toren', keyword: 'plots inzicht', today: 'Loopt iets anders dan gepland? Misschien opent het net een deur.', symbol: '⚡', colors: ['#C0A090', '#3A2A28'] },
  { n: 17, roman: 'XVII', name: 'De Ster', keyword: 'hoop, herstel', today: 'Er is hoop, ook als het traag gaat. Doe vandaag iets wat je oplaadt.', symbol: '✶', colors: ['#A0C0E0', '#2A3A5A'] },
  { n: 18, roman: 'XVIII', name: 'De Maan', keyword: 'gevoel, onzeker', today: 'Niet alles is al duidelijk, en dat mag. Geen grote beslissingen vandaag.', symbol: '☽', colors: ['#B0B0D8', '#2A2A48'] },
  { n: 19, roman: 'XIX', name: 'De Zon', keyword: 'vreugde, energie', today: 'Goeie energie vandaag. Gebruik ze voor iets wat je al even uitstelt.', symbol: '☀', colors: ['#F0C860', '#8A5A20'] },
  { n: 20, roman: 'XX', name: 'Het Oordeel', keyword: 'wakker worden, roeping', today: 'Wat roept je echt? Eén klein stapje in die richting telt.', symbol: '📯', colors: ['#C8B8A0', '#4A3E30'] },
  { n: 21, roman: 'XXI', name: 'De Wereld', keyword: 'af, heel', today: 'Iets is rond. Vier het even, voor je aan het volgende begint.', symbol: '◯', colors: ['#B8D0A0', '#3A5030'] },
];

export const tarotOf = (n?: number) => (typeof n === 'number' ? TAROT.find((c) => c.n === n) : undefined);

/** Willekeurige kaart, liefst niet dezelfde als gisteren. */
export function drawTarot(rand: () => number = Math.random, avoid?: number): number {
  for (let i = 0; i < 5; i++) {
    const n = Math.min(21, Math.floor(rand() * 22));
    if (n !== avoid) return n;
  }
  return avoid === 0 ? 1 : 0;
}
