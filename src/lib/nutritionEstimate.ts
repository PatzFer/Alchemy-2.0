import type { Recipe, RecipeIngredient } from '../types';

/**
 * Rough nutrition estimates, per 100 g (or 100 ml) of an ingredient.
 * Good enough for everyday choices; not a lab value.
 */
export interface Macros {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

interface FoodRow extends Macros {
  /** Words in the ingredient name; the first row with a matching word wins. */
  words: string[];
  /** Grams for one piece / tablespoon etc., when the unit is not g or ml. */
  pieceGrams?: number;
}

// Order matters: specific before general ("kippenbouillon" before "kip", "aardappelpuree" before "aardappel").
const FOOD_TABLE: FoodRow[] = [
  { words: ['bouillon', 'fond'], kcal: 6, protein: 0.6, carbs: 0.5, fat: 0.2 },
  { words: ['wijn'], kcal: 40, protein: 0, carbs: 1, fat: 0 }, // mostly cooked off
  { words: ['bier'], kcal: 45, protein: 0.4, carbs: 4, fat: 0 },
  { words: ['passata', 'tomatensaus', 'gepelde tomaten', 'tomatenblokjes'], kcal: 35, protein: 1.5, carbs: 6, fat: 0.3, pieceGrams: 15 },
  { words: ['boterham', 'brood', 'toast', 'pistolet', 'wrap'], kcal: 250, protein: 9, carbs: 46, fat: 3, pieceGrams: 35 },
  { words: ['aardappelpuree', 'puree van aardappel'], kcal: 100, protein: 2, carbs: 15, fat: 4 },
  { words: ['zoete aardappel'], kcal: 86, protein: 1.6, carbs: 20, fat: 0.1 },
  { words: ['aardappel', 'batata'], kcal: 80, protein: 2, carbs: 17, fat: 0.1, pieceGrams: 120 },
  { words: ['frietjes', 'frieten'], kcal: 280, protein: 3.5, carbs: 35, fat: 14 },
  { words: ['rijst', 'risotto', 'arroz', 'carolino', 'arborio', 'carnaroli'], kcal: 350, protein: 7, carbs: 78, fat: 0.6 },
  { words: ['lasagne'], kcal: 355, protein: 12, carbs: 71, fat: 1.5, pieceGrams: 20 },
  { words: ['gnocchi'], kcal: 150, protein: 4, carbs: 32, fat: 0.5 },
  { words: ['pasta', 'tagliatelle', 'pappardelle', 'penne', 'spaghetti', 'orzo', 'kritharaki', 'macaroni', 'fusilli'], kcal: 355, protein: 12, carbs: 71, fat: 1.5 },
  { words: ['bloem', 'maizena'], kcal: 350, protein: 10, carbs: 74, fat: 1, pieceGrams: 10 },
  { words: ['kipfilet', 'kalfslap', 'kalkoen', 'kipfiletreep'], kcal: 110, protein: 23, carbs: 0, fat: 1.5 },
  { words: ['kippendij', 'kippenbout', 'kippenboutvlees', 'kip ', 'frango', 'pollo', 'poulet'], kcal: 150, protein: 19, carbs: 0, fat: 8 },
  { words: ['gehakt'], kcal: 170, protein: 20, carbs: 0, fat: 10 },
  { words: ['steak', 'biefstuk', 'rundvlees', 'runderstoofvlees', 'rundsstoofvlees', 'stoofvlees', 'rund'], kcal: 150, protein: 21, carbs: 0, fat: 7 },
  { words: ['varkens', 'bifana', 'porco', 'karbonade', 'filet pur'], kcal: 140, protein: 21, carbs: 0, fat: 6 },
  { words: ['spek', 'pancetta', 'bacon'], kcal: 330, protein: 15, carbs: 0, fat: 30 },
  { words: ['chouriço', 'chourico', 'chorizo', 'salpic'], kcal: 300, protein: 22, carbs: 2, fat: 24 },
  { words: [' ham', 'hesp'], kcal: 110, protein: 18, carbs: 1, fat: 3, pieceGrams: 25 },
  { words: [' lam', 'lamsvlees'], kcal: 230, protein: 20, carbs: 0, fat: 16 },
  { words: ['zalm'], kcal: 200, protein: 20, carbs: 0, fat: 13 },
  { words: ['tonijn'], kcal: 115, protein: 25, carbs: 0, fat: 1 },
  { words: ['sardien', 'sardinha'], kcal: 210, protein: 24, carbs: 0, fat: 12 },
  { words: ['gamba', 'garnaal', 'garnalen', 'scampi'], kcal: 90, protein: 20, carbs: 0, fat: 1 },
  { words: ['inktvis', 'calamar', 'octopus', 'polvo', 'lula'], kcal: 85, protein: 16, carbs: 2, fat: 1 },
  { words: ['vis', 'dorade', 'zeebaars', 'pangasius', 'tilapia', 'heek'], kcal: 100, protein: 20, carbs: 0, fat: 2 },
  { words: ['eidooier'], kcal: 320, protein: 16, carbs: 1, fat: 27, pieceGrams: 17 },
  { words: [' ei ', ' eitje', 'eieren'], kcal: 140, protein: 12.5, carbs: 0.5, fat: 10, pieceGrams: 55 },
  { words: ['parmigiano', 'parmezaan', 'grana', 'pecorino'], kcal: 400, protein: 33, carbs: 0, fat: 29 },
  { words: ['mozzarella'], kcal: 250, protein: 18, carbs: 2, fat: 19 },
  { words: ['ricotta'], kcal: 150, protein: 10, carbs: 3, fat: 11 },
  { words: ['feta'], kcal: 265, protein: 14, carbs: 4, fat: 21 },
  { words: ['kwark', 'skyr'], kcal: 60, protein: 11, carbs: 4, fat: 0.2 },
  { words: ['emmentaler', 'gruyère', 'gruyere', 'kaas'], kcal: 390, protein: 27, carbs: 0, fat: 31, pieceGrams: 20 },
  { words: ['roomboter', 'boter', 'braadvet'], kcal: 740, protein: 0.5, carbs: 0.5, fat: 82, pieceGrams: 12 },
  { words: ['room'], kcal: 200, protein: 2.5, carbs: 3.5, fat: 20, pieceGrams: 15 },
  { words: ['melk & boter', 'melk en boter'], kcal: 75, protein: 3, carbs: 4.5, fat: 5 },
  { words: ['melk'], kcal: 47, protein: 3.4, carbs: 4.8, fat: 1.5 },
  { words: ['boter & bloem', 'roomboter & bloem'], kcal: 500, protein: 3, carbs: 37, fat: 41, pieceGrams: 15 },
  { words: ['olijfolie', 'olie'], kcal: 900, protein: 0, carbs: 0, fat: 100, pieceGrams: 12 },
  { words: ['stroop', 'honing', 'suiker'], kcal: 290, protein: 0.5, carbs: 72, fat: 0, pieceGrams: 20 },
  { words: ['massa de pimentão', 'paprikapasta'], kcal: 150, protein: 2, carbs: 10, fat: 10, pieceGrams: 15 },
  { words: ['kikkererwt', 'witte bonen', 'bonen', 'erwt'], kcal: 120, protein: 7, carbs: 18, fat: 2 },
  { words: ['appel'], kcal: 52, protein: 0.3, carbs: 12, fat: 0.2, pieceGrams: 150 },
  { words: ['sinaasappel'], kcal: 47, protein: 0.9, carbs: 10, fat: 0.1, pieceGrams: 150 },
  { words: ['chocolade'], kcal: 550, protein: 7, carbs: 40, fat: 38, pieceGrams: 10 },
  { words: ['citroen', 'limoen'], kcal: 25, protein: 0.4, carbs: 7, fat: 0.2, pieceGrams: 15 },
  {
    words: [
      'courgette', 'wortel', 'prei', 'paprika', 'champignon', 'porcini', 'witloof', 'boerenkool', 'couve', 'ui', 'sjalot',
      'selderij', 'spinazie', 'tomaat', 'aubergine', 'broccoli', 'bloemkool', 'boontjes', 'pompoen', 'kool', 'groente',
    ],
    kcal: 30, protein: 1.5, carbs: 5, fat: 0.3, pieceGrams: 80,
  },
  { words: ['knoflook'], kcal: 130, protein: 6, carbs: 28, fat: 0.5, pieceGrams: 5 },
];

/** Herbs, spices and seasonings that add nothing worth counting. */
const NEGLIGIBLE = ['laurier', 'tijm', 'rozemarijn', 'oregano', 'kruiden', 'nootmuskaat', 'peper', 'zout', 'kaneel', 'pimentón', 'pimenton', 'paprikapoeder', 'mosterd', 'peterselie', 'basilicum', 'saffraan'];

const UNIT_GRAMS: Record<string, number> = {
  g: 1, gram: 1, ml: 1, cl: 10, dl: 100, l: 1000, kg: 1000,
  el: 15, eetlepel: 15, tl: 5, theelepel: 5, mespunt: 0.5, snuf: 0.5,
  teen: 5, tenen: 5,
};

const normalizeName = (value: string) => ` ${value.toLocaleLowerCase('nl')} `;

function findRow(name: string): FoodRow | undefined {
  const text = normalizeName(name);
  // A fixed combination ("melk & boter") wins; otherwise the main part before "&" decides,
  // so "Roomboter & scheutje witte wijn" counts as butter and "Kaneelstokje & oregano" as a seasoning.
  const phraseRow = FOOD_TABLE.find((row) => row.words.some((word) => word.includes('&') && text.includes(word)));
  if (phraseRow) return phraseRow;
  const firstPart = `${text.split('&')[0]} `;
  const mainRow = FOOD_TABLE.find((row) => row.words.some((word) => firstPart.includes(word)));
  if (mainRow) return mainRow;
  if (NEGLIGIBLE.some((word) => firstPart.includes(word))) return undefined;
  return FOOD_TABLE.find((row) => row.words.some((word) => text.includes(word)));
}

function gramsFor(amount: number, unit: string, row: FoodRow): number {
  const key = unit.toLocaleLowerCase('nl').trim();
  if (key in UNIT_GRAMS) {
    // A tablespoon of oil or butter weighs a bit less than 15 g.
    if ((key === 'el' || key === 'eetlepel') && row.pieceGrams && row.pieceGrams < 15) return amount * row.pieceGrams;
    return amount * UNIT_GRAMS[key];
  }
  // stuk, stuks, plakken, vellen, struikjes, ...
  const piece = key.startsWith('struik') ? 120 : row.pieceGrams ?? 50;
  return amount * piece;
}

const ZERO: Macros = { kcal: 0, protein: 0, carbs: 0, fat: 0 };

export function estimateIngredient(ingredient: Pick<RecipeIngredient, 'name' | 'amountPerPerson' | 'unit'>): Macros {
  const row = findRow(ingredient.name);
  if (!row || !Number.isFinite(ingredient.amountPerPerson) || ingredient.amountPerPerson <= 0) return ZERO;
  const factor = gramsFor(ingredient.amountPerPerson, ingredient.unit, row) / 100;
  return {
    kcal: row.kcal * factor,
    protein: row.protein * factor,
    carbs: row.carbs * factor,
    fat: row.fat * factor,
  };
}

export function addMacros(a: Macros, b: Macros): Macros {
  return { kcal: a.kcal + b.kcal, protein: a.protein + b.protein, carbs: a.carbs + b.carbs, fat: a.fat + b.fat };
}

export function roundMacros(m: Macros): Macros {
  return {
    kcal: Math.round(m.kcal / 10) * 10,
    protein: Math.round(m.protein),
    carbs: Math.round(m.carbs),
    fat: Math.round(m.fat),
  };
}

const cache = new Map<string, Macros>();

/** Estimated macros for one portion of a recipe. */
export function estimateRecipePerPortion(recipe: Pick<Recipe, 'id' | 'ingredients'>): Macros {
  const key = `${recipe.id}:${recipe.ingredients.length}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const total = roundMacros(recipe.ingredients.reduce((sum, ingredient) => addMacros(sum, estimateIngredient(ingredient)), ZERO));
  cache.set(key, total);
  return total;
}

export function formatMacrosShort(m: Macros): string {
  return `~${m.kcal} kcal · ${m.protein} g eiwit`;
}
