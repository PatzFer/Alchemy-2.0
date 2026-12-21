import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateIngredient, estimateRecipePerPortion } from './nutritionEstimate';
import { CURATED_RECIPES } from './mealPlanningData';

const ing = (name: string, amountPerPerson: number, unit: string) => ({ name, amountPerPerson, unit });

test('meat and starch give sensible numbers', () => {
  const chicken = estimateIngredient(ing('Kipfilet', 200, 'g'));
  assert.equal(Math.round(chicken.protein), 46);
  const rice = estimateIngredient(ing('Witte rondkorrelige rijst (Carolino)', 75, 'g'));
  assert.ok(rice.kcal > 250 && rice.kcal < 270);
});

test('broth is not counted as chicken, champignons not as ham', () => {
  assert.ok(estimateIngredient(ing('Kippenbouillon', 250, 'ml')).kcal < 20);
  assert.ok(estimateIngredient(ing('Witte champignons (in kwartjes, gegaard)', 100, 'g')).protein < 3);
});

test('the main part before & decides', () => {
  assert.ok(estimateIngredient(ing('Roomboter & scheutje witte wijn', 15, 'g')).fat > 10);
  assert.equal(estimateIngredient(ing('Kaneelstokje & oregano', 1, 'stuk')).kcal, 0);
  assert.ok(estimateIngredient(ing('Halfvolle melk & boter (voor kaassaus)', 150, 'ml')).kcal < 150);
});

test('every curated recipe lands in a normal dinner range', () => {
  for (const recipe of CURATED_RECIPES) {
    const m = estimateRecipePerPortion(recipe);
    assert.ok(m.kcal >= 350 && m.kcal <= 1100, `${recipe.id}: ${m.kcal}`);
    assert.ok(m.protein >= 25, `${recipe.id}: ${m.protein}`);
  }
});
