import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkIngredientsAgainstTaste,
  tasteRulesFromProfile,
  tasteRulesForPrompt,
  upgradeFoodProfileTaste,
  TASTE_PROFILE_VERSION,
} from './foodTaste';
import { CURATED_RECIPES, generateWeeklyPlan } from './mealPlanningData';
import { DEFAULT_FOOD_PROFILE } from './foundationDefaults';

const rules = tasteRulesFromProfile();

test('never-eat items block a dish, also in other languages', () => {
  assert.deepEqual(checkIngredientsAgainstTaste(['Mexilhões'], rules).blocked, ['Mosselen']);
  assert.deepEqual(checkIngredientsAgainstTaste(['verse koriander'], rules).blocked, ['Koriander']);
  assert.ok(checkIngredientsAgainstTaste(['piri-piri olie'], rules).blocked.length > 0);
});

test('chouriço is not counted as worst', () => {
  assert.deepEqual(checkIngredientsAgainstTaste(['Chouriço (Portugese rookworst)'], rules).blocked, []);
});

test('vegetables she only eats hidden give a tip, not a block', () => {
  const check = checkIngredientsAgainstTaste(['courgette', 'champignons'], rules);
  assert.deepEqual(check.blocked, []);
  assert.deepEqual(check.hideThese.sort(), ['Champignons', 'Courgette']);
});

test('purees and powders need no tip', () => {
  assert.deepEqual(checkIngredientsAgainstTaste(['passata van tomaten', 'gerookt paprikapoeder'], rules).hideThese, []);
});

test('only apple and orange are fine as fruit', () => {
  assert.deepEqual(checkIngredientsAgainstTaste(['appel', 'sinaasappelsap', 'aardappelen'], rules).blocked, []);
  assert.ok(checkIngredientsAgainstTaste(['banaan'], rules).blocked.length > 0);
  assert.ok(checkIngredientsAgainstTaste(['granaatappelpitjes'], rules).blocked.length > 0);
});

test('prompt text names the rules', () => {
  const text = tasteRulesForPrompt(rules);
  assert.match(text, /Mosselen/);
  assert.match(text, /Appel of Sinaasappel/);
  assert.match(text, /gepureerd/);
});

test('old saved profile is upgraded once, keeping her own edits after that', () => {
  const saved = { ...DEFAULT_FOOD_PROFILE, dislikes: ['Geen fruit'], tasteProfileVersion: undefined, neverEat: undefined };
  const upgraded = upgradeFoodProfileTaste(saved, { ...saved } as typeof DEFAULT_FOOD_PROFILE);
  assert.equal(upgraded.tasteProfileVersion, TASTE_PROFILE_VERSION);
  assert.ok(upgraded.neverEat?.includes('Mosselen'));
  assert.deepEqual(upgraded.dislikes, ['Geen fruit behalve appel of sinaasappel']);

  const edited = { ...upgraded, neverEat: ['Rucola'] };
  assert.deepEqual(upgradeFoodProfileTaste(edited, edited).neverEat, ['Rucola']);
});

test('weekly plan never picks a recipe with something she never eats', () => {
  const profile = { ...DEFAULT_FOOD_PROFILE, neverEat: ['Kip'] };
  const days = Array.from({ length: 7 }, (_, i) => ({
    date: `2026-12-${String(21 + i).padStart(2, '0')}`,
    dayOfWeek: (['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const)[i],
    diningChoice: 'solo' as const,
  }));
  const plan = generateWeeklyPlan('2026-12-21', days, [], [], [], [], profile, 42);
  for (const day of plan.days) {
    const recipe = CURATED_RECIPES.find((r) => r.id === day.recipeId);
    assert.ok(recipe);
    assert.ok(!recipe.ingredients.some((ing) => ing.name.toLowerCase().includes('kip')), recipe.name);
  }
});
