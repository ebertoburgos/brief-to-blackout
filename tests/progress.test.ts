import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { Design } from '../src/engine/design';
import { addAttempt, attemptsOn, changeSettings, clearAttempts, countAttempts, designFrom, loadProgress } from '../src/storage/progress';

const KEY = 'brief-to-blackout';
const attempt = { code: 'FIRST', score: 650, stars: 2, cost: 3.2, slowestMs: 240 };
const design: Design = { parts: { app: { kind: 'app', position: { x: 0, y: 0 }, settings: { size: 'M' } } }, connections: [] };
let store: Map<string, string>;

beforeEach(() => {
  store = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('saved progress', () => {
  test('from before levels had names keeps its runs and settings', () => {
    store.set(KEY, JSON.stringify({ levelOne: [attempt, attempt], guideDone: true, pauseOnProblem: false }));
    const later = { ...attempt, score: 800 };
    addAttempt('video-streaming', 'launch', later, design);
    const progress = loadProgress();
    expect(attemptsOn(progress, 'video-streaming', 'launch')).toEqual([attempt, attempt, later]);
    expect(progress.settings).toEqual({ guideDone: true, pauseOnProblem: false });
  });

  test('is kept apart for each level', () => {
    addAttempt('video-streaming', 'launch', attempt, design);
    addAttempt('taxi-dispatch', 'launch', attempt, design);
    expect(attemptsOn(loadProgress(), 'taxi-dispatch', 'launch')).toEqual([attempt]);
    expect(attemptsOn(loadProgress(), 'taxi-dispatch', 'other')).toEqual([]);
    expect(countAttempts(loadProgress())).toBe(2);
  });

  test('can be deleted without losing the settings', () => {
    changeSettings({ guideDone: true });
    addAttempt('video-streaming', 'launch', attempt, design);
    clearAttempts();
    expect(countAttempts(loadProgress())).toBe(0);
    expect(loadProgress().settings.guideDone).toBe(true);
  });

  test('that is damaged starts fresh', () => {
    for (const saved of ['{', 'null', '[]', '"text"', '{"version":2,"attempts":{"a/b":4},"settings":null}']) {
      store.set(KEY, saved);
      expect(countAttempts(loadProgress())).toBe(0);
      expect(loadProgress().settings).toEqual({ guideDone: false, pauseOnProblem: true });
    }
  });

  test('keeps the last design that passed a level', () => {
    const other: Design = { ...design, parts: {} };
    addAttempt('video-streaming', 'launch', attempt, design);
    addAttempt('video-streaming', 'launch', { ...attempt, stars: 0 }, other);
    expect(designFrom(loadProgress(), 'video-streaming', 'launch')).toEqual(design);
    addAttempt('video-streaming', 'launch', attempt, other);
    expect(designFrom(loadProgress(), 'video-streaming', 'launch')).toEqual(other);
    clearAttempts();
    expect(designFrom(loadProgress(), 'video-streaming', 'launch')).toBeUndefined();
  });

  test('ignores a design that is damaged', () => {
    store.set(KEY, JSON.stringify({ version: 2, attempts: {}, designs: { 'a/b': { parts: { app: {} }, connections: [] }, 'a/c': design } }));
    expect(designFrom(loadProgress(), 'a', 'b')).toBeUndefined();
    expect(designFrom(loadProgress(), 'a', 'c')).toEqual(design);
  });
});
