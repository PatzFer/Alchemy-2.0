import React, { useMemo, useState } from 'react';
import { FoundationFoodProfile, NutritionState, Recipe } from '../../types';
import { CURATED_RECIPES } from '../../lib/mealPlanningData';
import { tasteRulesForPrompt, tasteRulesFromProfile } from '../../lib/foodTaste';
import { addMissingToShoppingList, MakeSuggestion, parseHaveList, suggestWhatToMake } from '../../lib/whatCanIMake';
import { estimateRecipePerPortion, formatMacrosShort } from '../../lib/nutritionEstimate';

interface WhatCanIMakePanelProps {
  nutrition: NutritionState;
  onUpdateNutrition: (nutrition: NutritionState) => void;
  foodProfile?: FoundationFoodProfile;
  onOpenAssistantWithPrompt?: (prompt: string) => void;
  onOpenRecipe: (recipe: Recipe, portions: number) => void;
  isNl: boolean;
}

export const WhatCanIMakePanel: React.FC<WhatCanIMakePanelProps> = ({
  nutrition,
  onUpdateNutrition,
  foodProfile,
  onOpenAssistantWithPrompt,
  onOpenRecipe,
  isNl,
}) => {
  const [request, setRequest] = useState('');
  const [portions, setPortions] = useState<1 | 2>(1);
  const [useInventory, setUseInventory] = useState(true);
  const [results, setResults] = useState<MakeSuggestion[] | null>(null);
  const [addedFor, setAddedFor] = useState<Record<string, number>>({});
  const rules = useMemo(() => tasteRulesFromProfile(foodProfile), [foodProfile]);
  const inventory = nutrition.inventory || [];

  const search = (event: React.FormEvent) => {
    event.preventDefault();
    const haveTerms = parseHaveList(request);
    if (haveTerms.length === 0 && !(useInventory && inventory.length > 0)) return;
    setAddedFor({});
    setResults(
      suggestWhatToMake({
        haveTerms,
        recipes: [...CURATED_RECIPES, ...(nutrition.customRecipes || [])],
        rules,
        inventory,
        useInventory,
        limit: 3,
      })
    );
  };

  const askJarvis = () => {
    if (!onOpenAssistantWithPrompt) return;
    const dislikes = (nutrition.dislikes || []).filter(Boolean);
    const prompt = [
      'Help me iets lekkers te koken met wat ik in huis heb.',
      request.trim() ? `Ik heb nog: ${request.trim()}.` : '',
      useInventory && inventory.length > 0
        ? `Verder in mijn keuken: ${inventory.filter((item) => !item.isUsed).map((item) => item.name).slice(0, 30).join(', ')}.`
        : '',
      `Koken voor ${portions} ${portions === 1 ? 'persoon' : 'personen'}.`,
      'Stel 2 of 3 eenvoudige gerechten voor, liefst Portugees, Belgisch of Italiaans, elk met een schatting van kcal en eiwit per portie.',
      'Als ik er een kies: geef de ingrediënten voor dat aantal personen, korte stappen en een boodschappenlijst met alleen wat ik nog moet kopen.',
      tasteRulesForPrompt(rules),
      dislikes.length ? `Vermijd ook: ${dislikes.join(', ')}.` : '',
    ]
      .filter(Boolean)
      .join(' ');
    onOpenAssistantWithPrompt(prompt);
  };

  const addToList = (suggestion: MakeSuggestion) => {
    const { list, added } = addMissingToShoppingList(nutrition.shoppingList || [], suggestion.missing, portions, suggestion.recipe.name);
    onUpdateNutrition({ ...nutrition, shoppingList: list });
    setAddedFor((prev) => ({ ...prev, [suggestion.recipe.id]: added }));
  };

  const names = (items: { name: string }[]) => items.map((item) => item.name.replace(/\s*\(.*?\)\s*/g, ' ').trim()).join(', ');

  return (
    <section className="rounded-2xl border border-[#DCD3C4] bg-[#F7F3EA] p-4 sm:p-5 space-y-3">
      <div>
        <h3 className="font-serif text-lg text-[#2C2825]">{isNl ? 'Wat kan ik maken?' : 'What can I make?'}</h3>
        <p className="text-xs text-[#70665A]">
          {isNl ? 'Zeg wat je nog hebt. Ik zoek in je recepten wat je ermee kunt maken, en wat je nog moet halen.' : 'Say what you have left. I look for what you can make and what you still need.'}
        </p>
      </div>

      <form onSubmit={search} className="space-y-2">
        <input
          type="text"
          value={request}
          onChange={(e) => setRequest(e.target.value)}
          placeholder={isNl ? 'Bijv. kip, room en champignons' : 'E.g. chicken, cream and mushrooms'}
          className="w-full px-4 py-3 rounded-xl bg-white border border-[#DDD4C5] text-sm text-[#2C2825] focus:outline-none focus:border-[#8C7654]"
        />
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C5346]">
          <span>{isNl ? 'Voor' : 'For'}</span>
          {[1, 2].map((count) => (
            <button
              key={count}
              type="button"
              onClick={() => setPortions(count as 1 | 2)}
              className={`px-3 py-1.5 rounded-full border ${portions === count ? 'bg-[#2C2825] text-white border-[#2C2825]' : 'bg-white border-[#DDD4C5]'}`}
            >
              {count === 1 ? (isNl ? '1 persoon' : '1 person') : isNl ? '2 personen' : '2 people'}
            </button>
          ))}
          <label className="flex items-center gap-1.5 ml-auto">
            <input type="checkbox" checked={useInventory} onChange={(e) => setUseInventory(e.target.checked)} />
            {isNl ? 'Ook mijn voorraad' : 'Include my stock'}
          </label>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <button type="submit" className="flex-1 px-5 py-3 rounded-xl bg-[#2C2825] text-[#FAF8F5] text-xs font-medium">
            {isNl ? 'Zoek in mijn recepten' : 'Search my recipes'}
          </button>
          {onOpenAssistantWithPrompt && (
            <button type="button" onClick={askJarvis} className="flex-1 px-5 py-3 rounded-xl border border-[#2C2825] text-[#2C2825] text-xs font-medium">
              {isNl ? 'Jarvis, verzin iets nieuws' : 'Jarvis, invent something new'}
            </button>
          )}
        </div>
      </form>

      {results && results.length === 0 && (
        <p className="text-xs text-[#70665A]">
          {isNl ? 'Niets in je recepten dat daarmee past. Vraag het Jarvis, die verzint iets in jouw stijl.' : 'Nothing in your recipes fits. Ask Jarvis for something new.'}
        </p>
      )}

      {results && results.length > 0 && (
        <div className="space-y-2">
          {results.map((suggestion) => {
            const macros = estimateRecipePerPortion(suggestion.recipe);
            const added = addedFor[suggestion.recipe.id];
            return (
              <div key={suggestion.recipe.id} className="rounded-xl bg-white border border-[#E8E2D5] p-3 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <h4 className="font-serif text-sm text-[#2C2825] leading-snug">{suggestion.recipe.name}</h4>
                  <span className="text-[11px] text-[#7A7167] whitespace-nowrap">{suggestion.recipe.totalMinutes} min</span>
                </div>
                <p className="text-[11px] text-[#7A7167]">{formatMacrosShort(macros)} {isNl ? 'per portie' : 'per portion'}</p>
                {suggestion.have.length > 0 && (
                  <p className="text-xs text-[#4E5B37]">✓ {isNl ? 'Heb je: ' : 'You have: '}{names(suggestion.have)}</p>
                )}
                <p className="text-xs text-[#7A3E2E]">
                  {suggestion.missing.length > 0 ? `${isNl ? 'Nog halen: ' : 'Still to buy: '}${names(suggestion.missing)}` : isNl ? 'Je hebt alles! (op de basis na)' : 'You have everything (apart from basics)!'}
                </p>
                {suggestion.basics.length > 0 && (
                  <p className="text-[11px] text-[#8A8175]">{isNl ? 'Basis, heb je meestal: ' : 'Basics: '}{names(suggestion.basics)}</p>
                )}
                {suggestion.hideThese.length > 0 && (
                  <p className="text-[11px] text-[#4E5B37]">{isNl ? 'Tip: pureer ' : 'Tip: blend '}{suggestion.hideThese.join(', ').toLocaleLowerCase('nl')}{isNl ? ' mee in de saus.' : ' into the sauce.'}</p>
                )}
                <div className="flex flex-wrap gap-2 pt-1">
                  <button type="button" onClick={() => onOpenRecipe(suggestion.recipe, portions)} className="px-3 py-1.5 rounded-lg bg-[#2C2825] text-white text-xs">
                    {isNl ? 'Recept bekijken' : 'View recipe'}
                  </button>
                  {suggestion.missing.length > 0 && (
                    <button
                      type="button"
                      onClick={() => addToList(suggestion)}
                      disabled={added !== undefined}
                      className="px-3 py-1.5 rounded-lg border border-[#2C2825] text-[#2C2825] text-xs disabled:opacity-60"
                    >
                      {added === undefined
                        ? isNl ? 'Zet op boodschappenlijst' : 'Add to shopping list'
                        : isNl ? `✓ ${added} op je lijst` : `✓ ${added} added`}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
