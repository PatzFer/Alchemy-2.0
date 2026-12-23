import test from 'node:test';
import assert from 'node:assert/strict';
import { dueLifeReminders, reminderTaskDate } from './lifeReminders';
import { planPushMessage } from './pushPlanner';

const keys = (today: string, state = {}, realm?: 'personal' | 'mariluna') => dueLifeReminders(today, state, realm).map((r) => r.cycleKey);

test('december: sociale bijdragen, Q1 plannen, Yule-voorbereiding voorbij, mutualiteit', () => {
  const k = keys('2026-12-10');
  assert.ok(k.includes('sociale-bijdragen-2026-Q4'));
  assert.ok(k.includes('content-kwartaal-2026-Q4'));
  assert.ok(k.includes('mutualiteit-2026'));
  const plan = dueLifeReminders('2026-12-10').find((r) => r.id === 'content-kwartaal')!;
  assert.match(plan.line, /Q1/);
  assert.match(plan.line, /Imbolc op 1 februari/);
  assert.match(plan.line, /Ostara/);
});

test('sociale bijdragen: vanaf een maand voor het einde van het kwartaal', () => {
  assert.ok(!keys('2027-02-28').includes('sociale-bijdragen-2027-Q1'));
  assert.ok(keys('2027-03-01').includes('sociale-bijdragen-2027-Q1'));
  assert.ok(!keys('2027-04-01').includes('sociale-bijdragen-2027-Q1'));
});

test('vrijgesteld van btw: geen btw in de boekhoudzin, Peppol alleen als ze aan bedrijven factureert', () => {
  const r = dueLifeReminders('2027-01-05').find((x) => x.id === 'kwartaal-boekhouding')!;
  assert.doesNotMatch(r.line, /btw|Peppol/i);
  const p = dueLifeReminders('2027-01-05', { invoicesCompanies: true }).find((x) => x.id === 'kwartaal-boekhouding')!;
  assert.match(p.line, /Peppol/);
});

test('jaar afronden in januari, voor vorig jaar', () => {
  const r = dueLifeReminders('2027-01-10').find((x) => x.id === 'jaar-afronden')!;
  assert.equal(r.cycleKey, 'jaar-afronden-2026');
  assert.match(r.line, /2026/);
  assert.ok(!keys('2026-12-28').some((k) => k.startsWith('jaar-afronden')));
});

test('prijzen eind januari en midden juli; belasting vanaf midden juni', () => {
  assert.ok(keys('2027-01-25').includes('prijzen-2027-jan'));
  assert.ok(keys('2027-07-15').includes('prijzen-2027-jul'));
  assert.ok(keys('2027-06-15', {}, 'personal').includes('personenbelasting-2027'));
  assert.ok(!keys('2027-06-14', {}, 'personal').includes('personenbelasting-2027'));
});

test('seizoensmoment een maand op voorhand', () => {
  const r = dueLifeReminders('2027-04-01', {}, 'mariluna').find((x) => x.id === 'seizoensmoment')!;
  assert.equal(r.cycleKey, 'moment-beltane-2027');
  assert.match(r.line, /Beltane \(1 mei\)/);
});

test('spiraal, identiteitskaart en paspoort alleen met een datum; spiraal discreet', () => {
  assert.ok(!keys('2027-03-01', {}, 'personal').some((k) => k.startsWith('spiraal')));
  const state = { dates: { iudPlaced: '2022-05-10', iudYears: 5, idCardExpires: '2027-04-15', passportExpires: '2027-05-01' } };
  const r = dueLifeReminders('2027-03-01', state, 'personal');
  const spiraal = r.find((x) => x.id === 'spiraal')!;
  assert.equal(spiraal.deadline, '2027-05-10');
  assert.equal(spiraal.discreet, true);
  assert.ok(r.some((x) => x.id === 'identiteitskaart'));
  assert.ok(r.some((x) => x.id === 'paspoort'));
});

test('abonnement dat jaarlijks verlengt: twee weken op voorhand', () => {
  const state = { contracts: [{ id: 'c1', realm: 'mariluna' as const, kind: 'abo' as const, name: 'Canva', price: 120, period: 'jaar' as const, renewDate: '2026-05-27' }] };
  assert.equal(dueLifeReminders('2027-05-12', state, 'mariluna').filter((r) => r.id === 'contract-c1').length, 0);
  const r = dueLifeReminders('2027-05-14', state, 'mariluna').find((x) => x.id === 'contract-c1')!;
  assert.match(r.line, /Canva verlengt op 27 mei \(€120 per jaar\)/);
  assert.equal(dueLifeReminders('2027-05-14', state, 'personal').filter((r) => r.id === 'contract-c1').length, 0);
});

test('afgehandeld, uitgesteld of uitgezet: niet meer tonen', () => {
  assert.ok(!keys('2027-07-01', { handled: { 'personenbelasting-2027': 'done' } }, 'personal').includes('personenbelasting-2027'));
  assert.ok(!keys('2027-07-01', { snooze: { 'personenbelasting-2027': '2027-07-04' } }, 'personal').includes('personenbelasting-2027'));
  assert.ok(keys('2027-07-04', { snooze: { 'personenbelasting-2027': '2027-07-04' } }, 'personal').includes('personenbelasting-2027'));
  assert.ok(!keys('2027-03-25', { off: ['kleerkast'] }, 'personal').includes('kleerkast-2027'));
});

test('privé en Mariluna blijven gescheiden', () => {
  assert.ok(dueLifeReminders('2026-12-10', {}, 'personal').every((r) => r.realm === 'personal'));
  assert.ok(dueLifeReminders('2026-12-10', {}, 'mariluna').every((r) => r.realm === 'mariluna'));
});

test('taakdatum: drie dagen voor de deadline, nooit in het verleden', () => {
  assert.equal(reminderTaskDate('2027-07-01', '2027-07-15'), '2027-07-12');
  assert.equal(reminderTaskDate('2027-07-14', '2027-07-15'), '2027-07-14');
});

test('melding: in de voormiddag, één keer, en discreet bij gezondheid', () => {
  const settings = { enabled: true, pushKinds: { morning: false, week_choice: false, moon: false, ideas: false, routine: false, day_guard: false } } as any;
  const clock = { date: '2027-03-01', minutes: 10 * 60 + 5, weekday: 1 } as any;
  const m = planPushMessage({ clock, settings, lifeReminders: { dates: { iudPlaced: '2022-05-10', iudYears: 5 }, off: ['sociale-bijdragen', 'content-kwartaal', 'kleerkast', 'seizoensmoment'] } } as any);
  assert.equal(m?.kind, 'life');
  assert.doesNotMatch(m!.title + m!.body, /spiraal|gynaecoloog/i);
  const again = planPushMessage({ clock, settings, lifeReminders: { off: ['seizoensmoment'] }, deliveries: [{ kind: 'life', dedupe_key: 'life:sociale-bijdragen-2027-Q1', local_date: '2027-02-28' }] as any } as any);
  assert.notEqual(again?.dedupeKey, 'life:sociale-bijdragen-2027-Q1');
  const evening = planPushMessage({ clock: { ...clock, minutes: 18 * 60 }, settings } as any);
  assert.notEqual(evening?.kind, 'life');
});

test('zelf iets laten onthouden: op de dag zelf, tot twee dagen erna, per wereld', () => {
  const state = { custom: [{ id: 'a', realm: 'personal' as const, title: 'test', date: '2026-12-24' }, { id: 'b', realm: 'mariluna' as const, title: 'test', date: '2026-12-24' }] };
  assert.equal(dueLifeReminders('2026-12-23', state).filter((r) => r.id.startsWith('custom')).length, 0);
  const p = dueLifeReminders('2026-12-24', state, 'personal').filter((r) => r.id.startsWith('custom'));
  assert.equal(p.length, 1);
  assert.equal(p[0].line, 'Je vroeg me hieraan te denken: test.');
  assert.equal(dueLifeReminders('2026-12-27', state).filter((r) => r.id.startsWith('custom')).length, 0);
});
