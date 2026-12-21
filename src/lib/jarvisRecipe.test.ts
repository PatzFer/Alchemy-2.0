import test from 'node:test';
import assert from 'node:assert/strict';
import { addCustomRecipe, recipeFromJarvis } from './jarvisRecipe';
import { estimateRecipePerPortion } from './nutritionEstimate';

const payload = {
  name: 'Frango com natas',
  cuisine: 'portuguese',
  shortDescription: 'Kip in romige saus met aardappel.',
  prepMinutes: 10,
  cookMinutes: 25,
  ingredients: [
    { name: 'Kipfilet', amountPerPerson: 180, unit: 'g', category: 'meat_fish' },
    { name: 'Room (culinair)', amountPerPerson: 50, unit: 'ml', category: 'dairy_chilled' },
    { name: 'Aardappelen', amountPerPerson: 200, unit: 'g', category: 'nonsense' },
  ],
  steps: ['Bak de kip.', 'Voeg room toe.'],
};

test('a Jarvis recipe becomes a saved recipe with nutrition', () => {
  const { recipe, problem } = recipeFromJarvis(payload, new Date('2026-12-21T10:00:00Z'));
  assert.equal(problem, undefined);
  assert.ok(recipe);
  assert.equal(recipe.cuisine, 'portuguese');
  assert.equal(recipe.totalMinutes, 35);
  assert.equal(recipe.isCustom, true);
  assert.equal(recipe.ingredients[2].category, 'pantry');
  assert.ok(estimateRecipePerPortion(recipe).protein >= 40);
});

test('totals for 2 people are turned into amounts per person', () => {
  const { recipe } = recipeFromJarvis({ ...payload, servings: 2, ingredients: [{ name: 'Kipfilet', amount: 360, unit: 'g' }, { name: 'Room', amount: 100, unit: 'ml' }] });
  assert.equal(recipe?.ingredients[0].amountPerPerson, 180);
});

test('incomplete recipes are refused with a reason', () => {
  assert.match(recipeFromJarvis({ name: 'Leeg' }).problem || '', /ingrediënten/);
  assert.match(recipeFromJarvis({ ...payload, steps: [] }).problem || '', /stappen/);
  assert.match(recipeFromJarvis('nope').problem || '', /geen recept/);
});

test('the same recipe is not saved twice', () => {
  const { recipe } = recipeFromJarvis(payload);
  const first = addCustomRecipe([], recipe!);
  const second = addCustomRecipe(first.list, { ...recipe!, id: 'other' });
  assert.equal(first.added, true);
  assert.equal(second.added, false);
  assert.equal(second.list.length, 1);
});
