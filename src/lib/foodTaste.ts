import type { FoundationFoodProfile, Recipe } from '../types';

/**
 * Patz' taste rules, kept simple:
 * - neverEat: never in a dish, not even hidden.
 * - onlyHidden: fine when pureed or invisible in a soup or sauce.
 * - fruitAllowed: the only fruit she eats; every other fruit is never.
 * - maybe: only if homemade / not sure yet.
 */
export const TASTE_PROFILE_VERSION = 1;

export const DEFAULT_NEVER_EAT: string[] = [
  'Worst',
  'Orgaanvlees (lever, niertjes)',
  'Mosselen',
  'Ansjovis',
  'Kabeljauw',
  'Tofu',
  'Kidneybonen',
  'Linzen',
  'Geitenkaas',
  'Yoghurt',
  'Komkommer',
  'Havermout',
  'Polenta',
  'Couscous',
  'Quinoa',
  'Bulgur',
  'Koriander',
  'Pikant (piri-piri, chili)',
  'Mayonaise',
  'Granola / muesli',
  'Pindakaas',
  'Rijstwafels',
  'Eiwitrepen',
  'Smoothies',
];

export const DEFAULT_ONLY_HIDDEN: string[] = [
  'Kikkererwten',
  'Courgette',
  'Aubergine',
  'Paprika',
  'Tomaat (in stukjes)',
  'Champignons',
  'Broccoli',
  'Bloemkool',
  'Spruitjes',
  'Witloof',
  'Knolselder',
  'Zoete aardappel',
  'Asperges',
  'Venkel',
  'Rode biet',
  'Artisjok',
  'Citroen / limoen (sap of rasp)',
];

export const DEFAULT_FRUIT_ALLOWED: string[] = ['Appel', 'Sinaasappel'];

export const DEFAULT_MAYBE: string[] = ['Eiwitshake (alleen zelfgemaakt)'];

/** Words that point to a taste item in ingredient names (Dutch, Portuguese, Italian, French, Spanish). */
const KEYWORDS: Record<string, string[]> = {
  'worst': ['worst', 'salsicha', 'saucisse', 'salsiccia', 'braadworst'],
  'orgaanvlees (lever, niertjes)': ['lever', 'niertjes', 'pens', 'fígado', 'figado', 'orgaan'],
  'mosselen': ['mossel', 'mexilh', 'moules', 'cozze'],
  'ansjovis': ['ansjovis', 'anchov', 'enchova', 'acciug'],
  'kabeljauw': ['kabeljauw', 'bacalhau', 'bacalao', 'cabillaud'],
  'tofu': ['tofu'],
  'kidneybonen': ['kidney', 'rode bonen'],
  'linzen': ['linzen', 'lentil', 'lenticch'],
  'geitenkaas': ['geitenkaas', 'chèvre', 'chevre', 'queijo de cabra'],
  'yoghurt': ['yoghurt', 'yogurt', 'iogurte'],
  'komkommer': ['komkommer', 'pepino', 'concombre'],
  'havermout': ['havermout', 'haver', 'oats', 'aveia'],
  'polenta': ['polenta'],
  'couscous': ['couscous'],
  'quinoa': ['quinoa'],
  'bulgur': ['bulgur', 'boelgoer'],
  'koriander': ['koriander', 'coentro', 'cilantro'],
  'pikant (piri-piri, chili)': ['piri', 'chili', 'cayenne', 'sambal', 'harissa', 'jalapeñ', 'jalapen', 'rode peper', 'peperoncin', 'pikant', 'malagueta'],
  'mayonaise': ['mayonaise', 'maionese', 'mayonnaise'],
  'granola / muesli': ['granola', 'muesli'],
  'pindakaas': ['pindakaas', 'pinda'],
  'rijstwafels': ['rijstwafel'],
  'eiwitrepen': ['eiwitreep', 'eiwitrepen', 'proteïnereep', 'proteinereep'],
  'smoothies': ['smoothie'],
  'kikkererwten': ['kikkererwt', 'grão', 'grao', 'ceci', 'garbanzo', 'pois chiche'],
  'courgette': ['courgette', 'zucchin', 'curgete'],
  'aubergine': ['aubergine', 'melanzan', 'beringela', 'berenjena'],
  'paprika': ['paprika', 'pimento', 'peperon', 'poivron', 'pimiento'],
  'tomaat (in stukjes)': ['tomaat', 'tomaten', 'tomate', 'pomodor', 'passata'],
  'champignons': ['champignon', 'paddenstoel', 'cogumelo', 'funghi', 'porcini'],
  'broccoli': ['broccoli', 'brócolo', 'brocolo'],
  'bloemkool': ['bloemkool', 'couve-flor', 'cavolfior'],
  'spruitjes': ['spruit'],
  'witloof': ['witloof', 'chicon', 'endive'],
  'knolselder': ['knolselder', 'céleri-rave', 'celeri-rave'],
  'zoete aardappel': ['zoete aardappel', 'batata doce', 'patate douce'],
  'asperges': ['asperge', 'espargo'],
  'venkel': ['venkel', 'finocchi', 'funcho', 'fenouil'],
  'rode biet': ['rode biet', 'biet', 'beterraba'],
  'artisjok': ['artisjok', 'carciof', 'alcachofra', 'artichaut'],
  'citroen / limoen (sap of rasp)': ['citroen', 'limoen', 'limão', 'limao', 'limone', 'citron'],
};

/** Words that look like a match but are fine (chouriço/chorizo is not "worst" for her). */
const EXCEPTIONS: Record<string, string[]> = {
  'worst': ['chouri', 'chorizo', 'salpic'],
};

/** Every other fruit: never, also not in a dessert. */
const OTHER_FRUIT_KEYWORDS = [
  'banaan', 'aardbei', 'framboos', 'frambozen', 'bessen', 'bosbes', 'blauwe bes', 'kersen', 'peer', 'peren',
  'perzik', 'nectarine', 'abrikoos', 'pruim', 'mango', 'ananas', 'druif', 'druiven', 'rozijn', 'krent',
  'dadel', 'vijg', 'meloen', 'watermeloen', 'kiwi', 'granaatappel', 'mandarijn', 'clementine', 'passievrucht',
  'cranberr', 'veenbes', 'papaja', 'lychee',
];

const ALREADY_HIDDEN_WORDS = ['poeder', 'puree', 'passata', 'saus', 'pulp', 'concentraat', 'gemalen', 'sap', 'rasp', 'pimentón', 'pimenton'];

const normalize = (value: string) => value.toLocaleLowerCase('nl').trim();

export function keywordsFor(label: string): string[] {
  const key = normalize(label);
  if (KEYWORDS[key]) return KEYWORDS[key];
  // Custom items: use the words before any bracket, e.g. "Rucola (rauw)" -> "rucola".
  const base = key.replace(/\(.*?\)/g, '').split(/[\/,]/).map((part) => part.trim()).filter((part) => part.length >= 3);
  return base.length > 0 ? base : [key];
}

export interface TasteRules {
  neverEat: string[];
  onlyHidden: string[];
  fruitAllowed: string[];
}

export function tasteRulesFromProfile(profile?: Partial<FoundationFoodProfile>): TasteRules {
  return {
    neverEat: profile?.neverEat ?? DEFAULT_NEVER_EAT,
    onlyHidden: profile?.onlyHidden ?? DEFAULT_ONLY_HIDDEN,
    fruitAllowed: profile?.fruitAllowed ?? DEFAULT_FRUIT_ALLOWED,
  };
}

export interface TasteCheck {
  /** Things in the recipe she never eats. */
  blocked: string[];
  /** Things that must be pureed or invisible in the sauce/soup. */
  hideThese: string[];
}

const matches = (text: string, keywords: string[]) => keywords.some((keyword) => text.includes(keyword));

export function checkIngredientsAgainstTaste(ingredientNames: string[], rules: TasteRules): TasteCheck {
  const blocked = new Set<string>();
  const hideThese = new Set<string>();
  for (const raw of ingredientNames) {
    const name = normalize(raw);
    if (!name) continue;
    let isBlocked = false;
    for (const label of rules.neverEat) {
      const exceptions = EXCEPTIONS[normalize(label)] || [];
      if (exceptions.some((word) => name.includes(word))) continue;
      if (matches(name, keywordsFor(label))) { blocked.add(label); isBlocked = true; }
    }
    const allowedFruit = rules.fruitAllowed.some((fruit) => matches(name, keywordsFor(fruit)));
    const otherFruit = OTHER_FRUIT_KEYWORDS.find((keyword) => name.includes(keyword));
    if (otherFruit && !(allowedFruit && !name.includes('granaatappel'))) {
      blocked.add(`Fruit (${otherFruit})`);
      isBlocked = true;
    }
    if (isBlocked) continue;
    // Powders, purees and sauces are already invisible: no need to warn.
    if (ALREADY_HIDDEN_WORDS.some((word) => name.includes(word))) continue;
    for (const label of rules.onlyHidden) {
      if (matches(name, keywordsFor(label))) hideThese.add(label);
    }
  }
  return { blocked: [...blocked], hideThese: [...hideThese] };
}

export function checkRecipeAgainstTaste(recipe: Pick<Recipe, 'ingredients'>, rules: TasteRules): TasteCheck {
  return checkIngredientsAgainstTaste(recipe.ingredients.map((ingredient) => ingredient.name), rules);
}

export function isRecipeAllowed(recipe: Pick<Recipe, 'ingredients'>, rules: TasteRules): boolean {
  return checkRecipeAgainstTaste(recipe, rules).blocked.length === 0;
}

/** Short Dutch instruction for Jarvis / AI recipe prompts. */
export function tasteRulesForPrompt(rules: TasteRules): string {
  const parts = [
    rules.neverEat.length ? `Nooit gebruiken (ook niet verstopt): ${rules.neverEat.join(', ')}.` : '',
    rules.onlyHidden.length
      ? `Alleen gepureerd of onzichtbaar in een soep of saus, nooit als zichtbare stukjes: ${rules.onlyHidden.join(', ')}.`
      : '',
    rules.fruitAllowed.length
      ? `Het enige fruit dat mag is ${rules.fruitAllowed.join(' of ')}; geen ander fruit, ook niet in desserts.`
      : 'Helemaal geen fruit.',
    'Geen rauwe groenten. Rijst alleen als Portugese rijst (arroz carolino) of risotto.',
  ];
  return parts.filter(Boolean).join(' ');
}

/**
 * One-time upgrade of a saved food profile to the structured taste rules.
 * The old free-text "Geen fruit" is replaced, since appel and sinaasappel are fine.
 */
export function upgradeFoodProfileTaste(saved: Partial<FoundationFoodProfile> | undefined, merged: FoundationFoodProfile): FoundationFoodProfile {
  if ((saved?.tasteProfileVersion ?? 0) >= TASTE_PROFILE_VERSION) return merged;
  const dislikes = (merged.dislikes || []).map((item) =>
    normalize(item) === 'geen fruit' ? 'Geen fruit behalve appel of sinaasappel' : item
  );
  return {
    ...merged,
    dislikes,
    neverEat: saved?.neverEat ?? DEFAULT_NEVER_EAT,
    onlyHidden: saved?.onlyHidden ?? DEFAULT_ONLY_HIDDEN,
    fruitAllowed: saved?.fruitAllowed ?? DEFAULT_FRUIT_ALLOWED,
    maybe: saved?.maybe ?? DEFAULT_MAYBE,
    noCouscousRule: true,
    noQuinoaRule: true,
    tasteProfileVersion: TASTE_PROFILE_VERSION,
  };
}
