import type { FoodLogEntry } from '../types';
import { checkIngredientsAgainstTaste, type TasteRules } from './foodTaste';
import type { Macros } from './nutritionEstimate';

export interface QuickFood extends Macros {
  id: string;
  label: string;
  /** Ingredient words, so the taste rules can hide what she doesn't eat. */
  contains: string[];
}

// Everyday things, rough estimates per portion as you'd normally eat it.
export const QUICK_FOODS: QuickFood[] = [
  { id: 'koffie-melk', label: 'Koffie met melk', kcal: 25, protein: 1, carbs: 2, fat: 1, contains: ['melk'] },
  { id: 'boterham-kaas', label: 'Boterham met kaas', kcal: 180, protein: 9, carbs: 17, fat: 8, contains: ['brood', 'kaas'] },
  { id: 'boterham-ham', label: 'Boterham met ham', kcal: 130, protein: 9, carbs: 17, fat: 3, contains: ['brood', 'ham'] },
  { id: 'boterham-choco', label: 'Boterham met choco', kcal: 160, protein: 3, carbs: 24, fat: 6, contains: ['brood', 'chocolade'] },
  { id: 'broodje-kaas-hesp', label: 'Broodje kaas-hesp', kcal: 350, protein: 20, carbs: 40, fat: 12, contains: ['brood', 'kaas', 'ham'] },
  { id: 'tosti', label: 'Croque / tosti ham-kaas', kcal: 330, protein: 20, carbs: 30, fat: 14, contains: ['brood', 'kaas', 'ham'] },
  { id: 'eieren', label: '2 eieren', kcal: 180, protein: 13, carbs: 1, fat: 13, contains: ['eieren'] },
  { id: 'kwark', label: 'Kom kwark of skyr', kcal: 95, protein: 16, carbs: 6, fat: 0, contains: ['kwark'] },
  { id: 'melk', label: 'Glas melk', kcal: 115, protein: 8, carbs: 12, fat: 4, contains: ['melk'] },
  { id: 'soep', label: 'Kom groentesoep', kcal: 150, protein: 5, carbs: 18, fat: 6, contains: ['groentesoep'] },
  { id: 'appel', label: 'Appel', kcal: 80, protein: 0, carbs: 19, fat: 0, contains: ['appel'] },
  { id: 'sinaasappel', label: 'Sinaasappel', kcal: 70, protein: 1, carbs: 15, fat: 0, contains: ['sinaasappel'] },
  { id: 'chocolade', label: '2 blokjes pure chocolade', kcal: 110, protein: 2, carbs: 8, fat: 8, contains: ['chocolade'] },
  { id: 'croissant', label: 'Croissant', kcal: 230, protein: 5, carbs: 26, fat: 12, contains: ['croissant'] },
  { id: 'pastel-nata', label: 'Pastel de nata', kcal: 220, protein: 4, carbs: 27, fat: 11, contains: ['pastel de nata'] },
  { id: 'friet', label: 'Kleine friet', kcal: 400, protein: 5, carbs: 50, fat: 20, contains: ['frietjes'] },
  { id: 'pizza', label: 'Halve pizza margherita', kcal: 450, protein: 18, carbs: 55, fat: 16, contains: ['mozzarella', 'tomatensaus'] },
  { id: 'wijn', label: 'Glas wijn', kcal: 120, protein: 0, carbs: 4, fat: 0, contains: ['wijn'] },
];

export function quickFoodsForTaste(rules: TasteRules): QuickFood[] {
  return QUICK_FOODS.filter((food) => checkIngredientsAgainstTaste(food.contains, rules).blocked.length === 0);
}

export function makeLogEntry(
  date: string,
  label: string,
  macros: Macros,
  source: FoodLogEntry['source'],
  extra: Partial<Pick<FoodLogEntry, 'recipeId' | 'portions'>> = {}
): FoodLogEntry {
  return {
    id: `food-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    date,
    label,
    kcal: Math.round(macros.kcal),
    protein: Math.round(macros.protein),
    carbs: Math.round(macros.carbs),
    fat: Math.round(macros.fat),
    source,
    timestamp: new Date().toISOString(),
    ...extra,
  };
}

/** Adds an entry and drops anything older than 90 days. */
export function appendFoodLog(log: FoodLogEntry[] = [], entry: FoodLogEntry, today: string): FoodLogEntry[] {
  const cutoff = new Date(`${today}T12:00:00`);
  cutoff.setDate(cutoff.getDate() - 90);
  const from = cutoff.toISOString().slice(0, 10);
  return [...log.filter((item) => item.date >= from), entry];
}
