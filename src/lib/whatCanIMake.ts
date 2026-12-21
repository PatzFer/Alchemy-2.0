import type { KitchenInventoryItem, Recipe, RecipeIngredient, ShoppingListItem } from '../types';
import { checkRecipeAgainstTaste, type TasteRules } from './foodTaste';

/**
 * "Ik heb nog X en Y, wat kan ik maken?"
 * Matches what she has against the recipes she likes, and says what is still missing.
 */

const BASIC_WORDS = [
  'olie', 'boter', 'bouillon', 'knoflook', 'zout', 'peper', 'bloem', 'laurier', 'tijm', 'oregano', 'rozemarijn',
  'kruiden', 'nootmuskaat', 'paprikapoeder', 'pimentón', 'pimenton', 'kaneel', 'mosterd', 'braadvet', 'wijn',
];

const SYNONYMS: Record<string, string[]> = {
  kip: ['kip', 'frango', 'pollo', 'poulet'],
  kippenvlees: ['kip'],
  rund: ['rund', 'biefstuk', 'stoofvlees', 'steak', 'ternera', 'bœuf'],
  rundvlees: ['rund', 'biefstuk', 'stoofvlees', 'steak'],
  steak: ['steak', 'biefstuk', 'rund'],
  biefstuk: ['biefstuk', 'steak'],
  varken: ['varken', 'bifana', 'porco'],
  varkensvlees: ['varken', 'bifana', 'porco'],
  gehakt: ['gehakt', 'albóndiga', 'albondiga'],
  ham: ['ham ', ' ham', 'hesp'],
  scampi: ['gamba', 'garnal', 'scampi'],
  garnalen: ['gamba', 'garnal', 'scampi'],
  gamba: ['gamba', 'garnal', 'scampi'],
  gambas: ['gamba', 'garnal', 'scampi'],
  aardappel: ['aardappel', 'batata'],
  aardappelen: ['aardappel', 'batata'],
  patatten: ['aardappel'],
  tomaat: ['tomaat', 'tomaten', 'tomate', 'passata', 'pomodor'],
  tomaten: ['tomaat', 'tomaten', 'tomate', 'passata', 'pomodor'],
  passata: ['passata', 'tomaat', 'tomaten'],
  pasta: ['pasta', 'tagliatelle', 'pappardelle', 'penne', 'spaghetti', 'orzo', 'kritharaki', 'lasagne'],
  rijst: ['rijst', 'risotto', 'arroz'],
  kaas: ['kaas', 'parmigiano', 'parmezaan', 'emmentaler', 'gruyère', 'gruyere', 'mozzarella'],
  parmezaan: ['parmigiano', 'parmezaan'],
  room: ['room (', 'room culinair', 'room,', ' room'],
  champignons: ['champignon', 'porcini', 'funghi'],
  wortel: ['wortel'],
  wortelen: ['wortel'],
  witloof: ['witloof', 'chicon'],
  prei: ['prei'],
  paprika: ['paprika', 'pimento'],
  melk: ['melk'],
  eieren: ['ei ', 'eidooier', 'eieren'],
  ei: ['ei ', 'eidooier', 'eieren'],
  chorizo: ['chouriço', 'chourico', 'chorizo'],
  chouriço: ['chouriço', 'chourico', 'chorizo'],
};

const FILLER = /^(?:ik|heb|nog|wat|een|beetje|halve|half|restje|stukje|ook|in|de|het|ijskast|koelkast|kast)\s+/;
const AMOUNT = /^\d+(?:[.,]\d+)?\s*(?:g|gr|gram|kg|ml|l|stuks?)?\s+/;

export function parseHaveList(text: string): string[] {
  return text
    .toLocaleLowerCase('nl')
    .replace(/[?!.]/g, ' ')
    .split(/[,;\n+]|\s(?:en|of|met|and)\s/)
    .map((part) => {
      let value = part.trim();
      for (let i = 0; i < 6; i += 1) value = value.replace(FILLER, '').replace(AMOUNT, '').trim();
      return value;
    })
    .filter((part) => part.length >= 2)
    .filter((part, index, all) => all.indexOf(part) === index);
}

function termKeywords(term: string): string[] {
  const t = term.toLocaleLowerCase('nl').trim();
  if (SYNONYMS[t]) return SYNONYMS[t];
  const stems = [t];
  if (t.length > 5 && t.endsWith('en')) stems.push(t.slice(0, -2));
  if (t.length > 4 && t.endsWith('s')) stems.push(t.slice(0, -1));
  return stems;
}

export function isBasicIngredient(ingredient: Pick<RecipeIngredient, 'name' | 'category'>): boolean {
  if (ingredient.category === 'spices_other') return true;
  const name = ingredient.name.toLocaleLowerCase('nl');
  const firstPart = name.split('&')[0];
  if (/(^|\s)(ui|uien|ui,)(\s|$)/.test(firstPart) || firstPart.startsWith('ui ')) return true;
  return BASIC_WORDS.some((word) => firstPart.includes(word));
}

const paddedName = (name: string) => ` ${name.toLocaleLowerCase('nl')} `;

function ingredientMatchesTerm(ingredientName: string, term: string): boolean {
  const name = paddedName(ingredientName);
  return termKeywords(term).some((keyword) => name.includes(keyword));
}

function inInventory(ingredientName: string, inventory: KitchenInventoryItem[]): boolean {
  const name = ingredientName.toLocaleLowerCase('nl');
  const firstWord = name.split(/[\s(/&,]/)[0];
  return inventory.some((item) => {
    if (item.isUsed) return false;
    const invName = item.name.toLocaleLowerCase('nl');
    const invFirst = invName.split(/[\s(/&,]/)[0];
    return (firstWord.length >= 3 && invName.includes(firstWord)) || (invFirst.length >= 3 && name.includes(invFirst));
  });
}

export interface MakeSuggestion {
  recipe: Recipe;
  /** What she typed that this recipe uses. */
  usedTerms: string[];
  /** Recipe ingredients she has (typed or in stock). */
  have: RecipeIngredient[];
  /** Main ingredients still to buy. */
  missing: RecipeIngredient[];
  /** Basics like oil, garlic, broth: usually at home. */
  basics: RecipeIngredient[];
  /** Vegetables to blend or hide. */
  hideThese: string[];
}

export function suggestWhatToMake(options: {
  haveTerms: string[];
  recipes: Recipe[];
  rules: TasteRules;
  inventory?: KitchenInventoryItem[];
  useInventory?: boolean;
  limit?: number;
}): MakeSuggestion[] {
  const { haveTerms, recipes, rules, inventory = [], useInventory = true, limit = 3 } = options;
  const results: { suggestion: MakeSuggestion; score: number }[] = [];

  for (const recipe of recipes) {
    const taste = checkRecipeAgainstTaste(recipe, rules);
    if (taste.blocked.length > 0) continue;

    const usedTerms = new Set<string>();
    const have: RecipeIngredient[] = [];
    const missing: RecipeIngredient[] = [];
    const basics: RecipeIngredient[] = [];

    for (const ingredient of recipe.ingredients) {
      if (isBasicIngredient(ingredient)) {
        basics.push(ingredient);
        continue;
      }
      const matchedTerms = haveTerms.filter((term) => ingredientMatchesTerm(ingredient.name, term));
      matchedTerms.forEach((term) => usedTerms.add(term));
      if (matchedTerms.length > 0 || (useInventory && inInventory(ingredient.name, inventory))) {
        have.push(ingredient);
      } else {
        missing.push(ingredient);
      }
    }

    if (haveTerms.length > 0 && usedTerms.size === 0) continue;
    if (haveTerms.length === 0 && have.length === 0) continue;

    const score = usedTerms.size * 10 + have.length * 2 - missing.length * 3;
    results.push({ suggestion: { recipe, usedTerms: [...usedTerms], have, missing, basics, hideThese: taste.hideThese }, score });
  }

  results.sort((a, b) => b.score - a.score || a.suggestion.missing.length - b.suggestion.missing.length);
  return results.slice(0, limit).map((entry) => entry.suggestion);
}

/** Adds missing ingredients for the chosen number of portions; skips what is already on the list. */
export function addMissingToShoppingList(
  current: ShoppingListItem[],
  missing: RecipeIngredient[],
  portions: number,
  recipeName: string
): { list: ShoppingListItem[]; added: number } {
  const list = [...current];
  let added = 0;
  for (const ingredient of missing) {
    const amount = Math.round(ingredient.amountPerPerson * Math.max(1, portions) * 10) / 10;
    const existing = list.find((item) => !item.checked && item.name.toLocaleLowerCase('nl') === ingredient.name.toLocaleLowerCase('nl'));
    if (existing) {
      const sources = new Set([...(existing.sourceRecipeNames || []), recipeName]);
      const index = list.indexOf(existing);
      list[index] = { ...existing, sourceRecipeNames: [...sources] };
      continue;
    }
    list.push({
      id: `shop-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      name: ingredient.name,
      quantity: `${amount} ${ingredient.unit}`,
      category: ingredient.category,
      checked: false,
      alreadyInStock: false,
      sourceRecipeNames: [recipeName],
    });
    added += 1;
  }
  return { list, added };
}
