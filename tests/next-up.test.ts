import { expect, test } from 'vitest';
import type { LevelInfo, Scenario } from '../src/scenarios/format';
import { nextUp } from '../src/screens/title/next-up';
import { readProgress } from '../src/storage/progress';

const level = (number: number, playable = true): LevelInfo => ({
  id: `level-${number}`,
  number,
  name: `Level ${number}`,
  chapter: '',
  difficulty: 1,
  situation: '',
  teaches: '',
  unlocks: [],
  load: playable ? () => Promise.reject(new Error('not needed')) : undefined,
});
const scenario = (id: string): Scenario => ({ id, order: 1, icon: 'app', name: id, need: '', challenge: '', levels: [level(1), level(2), level(3, false)] });
const scenarios = [scenario('shop'), scenario('bank')];
const passed = { code: 'FIRST', score: 600, stars: 2, cost: 1, slowestMs: 1 };
const after = (...levels: string[]) => readProgress({ version: 2, attempts: Object.fromEntries(levels.map((id) => [id, [passed]])) });

test('a new player has nothing to continue', () => {
  expect(nextUp(after(), scenarios)).toBeUndefined();
});
test('continues with the first level that is not passed, in a scenario that was started', () => {
  expect(nextUp(after('bank/level-1'), scenarios)).toMatchObject({ scenario: { id: 'bank' }, info: { number: 2 } });
  expect(nextUp(after('bank/level-1', 'bank/level-2'), scenarios)).toBeUndefined();
});
test('a level that was left open comes first', () => {
  const left = { scenario: 'shop', level: 'level-1', code: 'ABCDE' };
  expect(nextUp(after('bank/level-1'), scenarios, left)).toMatchObject({ scenario: { id: 'shop' }, info: { number: 1 }, code: 'ABCDE' });
});
test('a level that no longer exists is skipped', () => {
  for (const id of ['gone', 'level-3']) expect(nextUp(after(), scenarios, { scenario: 'shop', level: id, code: 'FIRST' })).toBeUndefined();
});
