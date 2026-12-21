import React, { useState } from 'react';
import { FoundationFoodProfile } from '../../types';
import { tasteRulesFromProfile } from '../../lib/foodTaste';

interface TasteProfileEditorProps {
  foodProfile?: FoundationFoodProfile;
  onUpdateFoodProfile?: (profile: FoundationFoodProfile) => void;
  isNl: boolean;
}

type Group = 'neverEat' | 'onlyHidden' | 'fruitAllowed';

const GROUPS: { id: Group; nl: string; en: string; hintNl: string; hintEn: string; tone: string }[] = [
  { id: 'neverEat', nl: 'Nooit', en: 'Never', hintNl: 'Ook niet verstopt.', hintEn: 'Not even hidden.', tone: 'bg-[#F6E9E4] text-[#7A3E2E]' },
  { id: 'onlyHidden', nl: 'Alleen onzichtbaar', en: 'Only hidden', hintNl: 'Oké als het gepureerd in soep of saus zit.', hintEn: 'Fine when pureed in a soup or sauce.', tone: 'bg-[#EEF1E6] text-[#4E5B37]' },
  { id: 'fruitAllowed', nl: 'Fruit dat wel mag', en: 'Fruit that is fine', hintNl: 'Al het andere fruit: nee, ook niet in een dessert.', hintEn: 'Any other fruit: no, not even in a dessert.', tone: 'bg-[#F5EEDD] text-[#7A5B22]' },
];

export const TasteProfileEditor: React.FC<TasteProfileEditorProps> = ({ foodProfile, onUpdateFoodProfile, isNl }) => {
  const rules = tasteRulesFromProfile(foodProfile);
  const [draft, setDraft] = useState('');
  const [draftGroup, setDraftGroup] = useState<Group>('neverEat');
  const canEdit = Boolean(foodProfile && onUpdateFoodProfile);

  const save = (group: Group, items: string[]) => {
    if (!foodProfile || !onUpdateFoodProfile) return;
    onUpdateFoodProfile({ ...foodProfile, ...rulesToProfile(rules), [group]: items });
  };

  const remove = (group: Group, item: string) => save(group, rules[group].filter((entry) => entry !== item));

  const add = (event: React.FormEvent) => {
    event.preventDefault();
    const value = draft.trim();
    if (!value) return;
    const lower = value.toLocaleLowerCase('nl');
    // An item lives in one group only.
    const cleaned = { ...rules };
    (Object.keys(cleaned) as Group[]).forEach((group) => {
      cleaned[group] = cleaned[group].filter((entry) => entry.toLocaleLowerCase('nl') !== lower);
    });
    cleaned[draftGroup] = [...cleaned[draftGroup], value];
    if (foodProfile && onUpdateFoodProfile) onUpdateFoodProfile({ ...foodProfile, ...cleaned });
    setDraft('');
  };

  return (
    <section className="rounded-2xl border border-[#E5DDD0] bg-[#FCFAF6] p-4 space-y-4">
      <div>
        <h4 className="text-sm font-medium text-[#2C2825]">{isNl ? 'Wat je lust (en wat niet)' : 'What you like (and what not)'}</h4>
        <p className="text-xs text-[#7A7167]">
          {isNl
            ? 'Het weekmenu, de recepten en Jarvis houden hier altijd rekening mee. Tik op × om iets weg te halen.'
            : 'The weekly menu, recipes and Jarvis always respect this. Tap × to remove something.'}
        </p>
      </div>

      {GROUPS.map((group) => (
        <div key={group.id} className="space-y-1.5">
          <div className="flex items-baseline gap-2">
            <span className="text-xs font-semibold text-[#2C2825]">{isNl ? group.nl : group.en}</span>
            <span className="text-[11px] text-[#8A8175]">{isNl ? group.hintNl : group.hintEn}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {rules[group.id].map((item) => (
              <span key={item} className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs ${group.tone}`}>
                {item}
                {canEdit && (
                  <button type="button" aria-label={`${isNl ? 'Verwijder' : 'Remove'} ${item}`} onClick={() => remove(group.id, item)} className="font-semibold opacity-70 hover:opacity-100">
                    ×
                  </button>
                )}
              </span>
            ))}
            {rules[group.id].length === 0 && <span className="text-xs text-[#8A8175] italic">{isNl ? 'Niets.' : 'Nothing.'}</span>}
          </div>
        </div>
      ))}

      {canEdit && (
        <form onSubmit={add} className="flex flex-col sm:flex-row gap-2 pt-1">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={isNl ? 'Iets toevoegen, bv. rucola' : 'Add something, e.g. rocket'}
            className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white border border-[#DDD4C5] text-xs text-[#2C2825]"
          />
          <select
            value={draftGroup}
            onChange={(e) => setDraftGroup(e.target.value as Group)}
            className="px-3 py-2 rounded-xl bg-white border border-[#DDD4C5] text-xs text-[#2C2825]"
          >
            {GROUPS.map((group) => (
              <option key={group.id} value={group.id}>{isNl ? group.nl : group.en}</option>
            ))}
          </select>
          <button type="submit" disabled={!draft.trim()} className="px-3 py-2 rounded-xl bg-[#2C2825] text-white text-xs disabled:opacity-40">
            {isNl ? 'Toevoegen' : 'Add'}
          </button>
        </form>
      )}
    </section>
  );
};

function rulesToProfile(rules: ReturnType<typeof tasteRulesFromProfile>): Pick<FoundationFoodProfile, Group> {
  return { neverEat: rules.neverEat, onlyHidden: rules.onlyHidden, fruitAllowed: rules.fruitAllowed };
}
