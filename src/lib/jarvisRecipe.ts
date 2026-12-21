import type { CuisineType, Recipe, RecipeIngredient } from '../types';

/** Turns the SAVE_RECIPE action from Jarvis into a safe, complete recipe. */

const CUISINES: CuisineType[] = ['portuguese', 'belgian', 'italian', 'spanish', 'greek', 'french', 'european'];
const CATEGORIES: RecipeIngredient['category'][] = ['meat_fish', 'dairy_chilled', 'vegetables', 'pantry', 'spices_other'];

const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const num = (value: unknown, min: number, max: number, fallback: number) => {
  const n = typeof value === 'number' ? value : Number(String(value ?? '').replace(',', '.'));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

export function recipeFromJarvis(payload: unknown, now = new Date()): { recipe?: Recipe; problem?: string } {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return { problem: 'Er zat geen recept in.' };
  const data = payload as Record<string, unknown>;
  const name = text(data.name ?? data.title, 120);
  if (!name) return { problem: 'Het recept had geen naam.' };

  // Amounts are per person; if Jarvis gave totals for 2, divide.
  const servings = num(data.servings, 1, 8, 1);
  const rawIngredients = Array.isArray(data.ingredients) ? data.ingredients.slice(0, 30) : [];
  const ingredients: RecipeIngredient[] = rawIngredients
    .map((raw, index): RecipeIngredient | null => {
      if (!raw || typeof raw !== 'object') return null;
      const item = raw as Record<string, unknown>;
      const ingredientName = text(item.name, 100);
      if (!ingredientName) return null;
      const perPerson = item.amountPerPerson !== undefined
        ? num(item.amountPerPerson, 0, 2000, 0)
        : num(item.amount, 0, 4000, 0) / servings;
      const category = CATEGORIES.includes(item.category as RecipeIngredient['category'])
        ? (item.category as RecipeIngredient['category'])
        : 'pantry';
      return {
        id: `ji-${index + 1}`,
        name: ingredientName,
        amountPerPerson: Math.round(perPerson * 10) / 10,
        unit: text(item.unit, 20) || 'stuk',
        category,
      };
    })
    .filter((item): item is RecipeIngredient => item !== null);
  if (ingredients.length < 2) return { problem: 'Er stonden te weinig ingrediënten in.' };

  const steps = (Array.isArray(data.steps) ? data.steps : [])
    .map((step) => text(step, 500))
    .filter(Boolean)
    .slice(0, 15);
  if (steps.length === 0) return { problem: 'Er stonden geen stappen in.' };

  const prepMinutes = Math.round(num(data.prepMinutes, 0, 240, 15));
  const cookMinutes = Math.round(num(data.cookMinutes, 0, 600, 30));
  const cuisine = CUISINES.includes(data.cuisine as CuisineType) ? (data.cuisine as CuisineType) : 'european';
  const slug = name.toLocaleLowerCase('nl').normalize('NFD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

  return {
    recipe: {
      id: `jarvis-${slug}-${now.getTime().toString(36)}`,
      name,
      cuisine,
      shortDescription: text(data.shortDescription ?? data.description, 240) || 'Bewaard van Jarvis.',
      prepMinutes,
      cookMinutes,
      totalMinutes: prepMinutes + cookMinutes,
      isSlowcooker: /slowcooker/i.test(name) || data.isSlowcooker === true,
      proteinGramsPerPerson: Math.round(num(data.proteinGramsPerPerson, 0, 150, 0)),
      ingredients,
      steps,
      isCustom: true,
    },
  };
}

/** Adds the recipe unless one with the same name is already saved. */
export function addCustomRecipe(current: Recipe[] = [], recipe: Recipe): { list: Recipe[]; added: boolean } {
  const key = recipe.name.toLocaleLowerCase('nl');
  if (current.some((item) => item.name.toLocaleLowerCase('nl') === key)) return { list: current, added: false };
  return { list: [...current, recipe], added: true };
}
