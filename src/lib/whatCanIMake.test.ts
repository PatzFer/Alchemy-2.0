import test from 'node:test';
import assert from 'node:assert/strict';
import { addMissingToShoppingList, isBasicIngredient, parseHaveList, suggestWhatToMake } from './whatCanIMake';
import { CURATED_RECIPES } from './mealPlanningData';
import { tasteRulesFromProfile } from './foodTaste';

const rules = tasteRulesFromProfile();

test('reads a normal sentence into ingredients', () => {
  assert.deepEqual(parseHaveList('Ik heb nog kip, room en 200 g champignons'), ['kip', 'room', 'champignons']);
  assert.deepEqual(parseHaveList('gehakt + passata'), ['gehakt', 'passata']);
});

test('oil, garlic and broth count as basics', () => {
  assert.ok(isBasicIngredient({ name: 'Olijfolie extra vierge', category: 'pantry' }));
  assert.ok(isBasicIngredient({ name: 'Kippenbouillon', category: 'pantry' }));
  assert.ok(isBasicIngredient({ name: 'Ui & knoflook (fijngesneden)', category: 'vegetables' }));
  assert.ok(!isBasicIngredient({ name: 'Kipfilet', category: 'meat_fish' }));
});

test('kip and champignons finds a recipe that uses both', () => {
  const results = suggestWhatToMake({ haveTerms: ['kip', 'champignons'], recipes: CURATED_RECIPES, rules, useInventory: false });
  assert.ok(results.length > 0);
  assert.deepEqual(results[0].usedTerms.sort(), ['champignons', 'kip']);
  assert.ok(results[0].missing.every((ing) => !/kip|champignon/i.test(ing.name)));
});

test('a recipe with something she never eats is never suggested', () => {
  const strict = { ...rules, neverEat: [...rules.neverEat, 'Gehakt'] };
  const results = suggestWhatToMake({ haveTerms: ['gehakt'], recipes: CURATED_RECIPES, rules: strict, useInventory: false, limit: 10 });
  assert.equal(results.length, 0);
});

test('missing items go on the shopping list once, scaled for 2', () => {
  const missing = [{ id: 'x', name: 'Room (culinair)', amountPerPerson: 30, unit: 'ml', category: 'dairy_chilled' as const }];
  const first = addMissingToShoppingList([], missing, 2, 'Test');
  assert.equal(first.added, 1);
  assert.equal(first.list[0].quantity, '60 ml');
  const second = addMissingToShoppingList(first.list, missing, 2, 'Ander recept');
  assert.equal(second.added, 0);
  assert.deepEqual(second.list[0].sourceRecipeNames, ['Test', 'Ander recept']);
});

test('a new weekly plan keeps the items she added herself', async () => {
  const { keepOwnShoppingItems } = await import('./mealPlanningData');
  const item = (name: string, source?: string, checked = false) => ({
    id: name, name, quantity: '1 stuk', category: 'pantry' as const, checked, alreadyInStock: false,
    sourceRecipeNames: source ? [source] : undefined,
  });
  const oldRecipe = CURATED_RECIPES[0];
  const previousPlan = { id: 'p', weekStartDate: '2026-12-14', plannedAt: '', days: [{ date: '2026-12-14', dayOfWeek: 'monday' as const, diningChoice: 'solo' as const, status: 'planned' as const, recipeId: oldRecipe.id }] };
  const result = keepOwnShoppingItems(
    [item('Kipfilet', 'Nieuw')],
    [item('Wc-papier'), item('Room (culinair)', 'Vol-au-vent'), item('Oud ding', oldRecipe.name), item('Afgevinkt', undefined, true), item('kipfilet')],
    previousPlan
  );
  assert.deepEqual(result.map((i) => i.name), ['Kipfilet', 'Wc-papier', 'Room (culinair)']);
});
