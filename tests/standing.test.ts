import { expect, test } from 'vitest';
import type { LevelInfo, Scenario } from '../src/scenarios/format';
import { standing } from '../src/screens/scenarios/standing';
import { readProgress } from '../src/storage/progress';

const level = (number: number, difficulty: number, playable = true): LevelInfo => ({
  id: `level-${number}`,
  number,
  name: `Level ${number}`,
  chapter: '',
  difficulty,
  situation: '',
  teaches: '',
  unlocks: [],
  load: playable ? () => Promise.reject(new Error('not needed')) : undefined,
});
const scenario: Scenario = {
  id: 'shop',
  order: 1,
  icon: 'app',
  name: 'Shop',
  need: '',
  challenge: '',
  levels: [level(1, 1), level(2, 3), level(3, 5, false)],
};
const run = (stars: number) => ({ code: 'FIRST', score: stars * 200, stars, cost: 1, slowestMs: 1 });
const after = (attempts: Record<string, ReturnType<typeof run>[]>) => standing(readProgress({ version: 2, attempts }), scenario);

test('counts only the levels that can be played', () => {
  expect(after({})).toMatchObject({ levels: 2, difficulty: 'Easy to Challenging', played: false, passed: 0, stars: 0 });
});

test('a failed level counts as played, but not as passed', () => {
  const now = after({ 'shop/level-1': [run(0)] });
  expect(now).toMatchObject({ played: true, passed: 0 });
  expect(now.next?.number).toBe(1);
});

test('points to the first level that is not passed, and adds up the best stars', () => {
  const now = after({ 'shop/level-1': [run(1), run(3)] });
  expect(now).toMatchObject({ passed: 1, stars: 3 });
  expect(now.next?.number).toBe(2);
  expect(after({ 'shop/level-1': [run(3)], 'shop/level-2': [run(2)] }).next).toBeUndefined();
});
