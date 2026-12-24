import { describe, expect, test } from 'vitest';
import { scenarios } from '../src/scenarios';

const folders = Object.keys(import.meta.glob(['../src/scenarios/*/index.ts', '!../src/scenarios/_template/index.ts'])).map((path) => path.split('/').at(-2));

test('every scenario folder is found, and its id is the folder name', () => {
  expect(scenarios.map(({ id }) => id).sort()).toEqual(folders.sort());
  expect(scenarios[0].id).toBe('video-streaming');
});

describe.each(scenarios)('$name', ({ id, levels }) => {
  test('has ids that work in an address', () => {
    for (const part of [id, ...levels.map((level) => level.id)]) expect(part).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(new Set(levels.map((level) => level.id)).size).toBe(levels.length);
  });

  test('has levels numbered in order', () => {
    expect(levels.map((level) => level.number)).toEqual(levels.map((_, index) => index + 1));
  });

  test('introduces at most six components a level, each only once', () => {
    for (const level of levels) expect(level.unlocks.length).toBeLessThanOrEqual(6);
    const names = levels.flatMap((level) => level.unlocks);
    expect(new Set(names).size).toBe(names.length);
  });
});
