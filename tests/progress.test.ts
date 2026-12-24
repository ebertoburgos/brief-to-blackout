import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { addAttempt, attemptsOn, changeSettings, clearAttempts, countAttempts, loadProgress } from '../src/storage/progress';

const KEY = 'brief-to-blackout';
const attempt = { code: 'FIRST', score: 650, stars: 2, cost: 3.2, slowestMs: 240 };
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
    addAttempt('video-streaming', 'launch', later);
    const progress = loadProgress();
    expect(attemptsOn(progress, 'video-streaming', 'launch')).toEqual([attempt, attempt, later]);
    expect(progress.settings).toEqual({ guideDone: true, pauseOnProblem: false });
  });

  test('is kept apart for each level', () => {
    addAttempt('video-streaming', 'launch', attempt);
    addAttempt('taxi-dispatch', 'launch', attempt);
    expect(attemptsOn(loadProgress(), 'taxi-dispatch', 'launch')).toEqual([attempt]);
    expect(attemptsOn(loadProgress(), 'taxi-dispatch', 'other')).toEqual([]);
    expect(countAttempts(loadProgress())).toBe(2);
  });

  test('can be deleted without losing the settings', () => {
    changeSettings({ guideDone: true });
    addAttempt('video-streaming', 'launch', attempt);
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
});
