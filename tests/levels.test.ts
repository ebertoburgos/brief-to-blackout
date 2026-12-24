import { expect, test } from 'vitest';
import { levels } from '../src/levels/levels';

test('levels are numbered in order', () => {
  expect(levels.map((level) => level.number)).toEqual(levels.map((_, index) => index + 1));
});

test('no level introduces more than six components', () => {
  for (const level of levels) expect(level.unlocks.length).toBeLessThanOrEqual(6);
});

test('each component unlocks only once', () => {
  const names = levels.flatMap((level) => level.unlocks);
  expect(new Set(names).size).toBe(names.length);
});
