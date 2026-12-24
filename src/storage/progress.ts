import type { Design } from '../engine/design';

/**
 * Progress lives in this browser only. If storage is blocked, the game still works but forgets.
 * Everything that reads or writes it goes through this file, so a server could replace the browser later.
 */
const KEY = 'brief-to-blackout';
const VERSION = 2;

export interface Attempt {
  code: string;
  score: number;
  stars: number;
  cost: number;
  slowestMs: number;
}
export interface Settings {
  guideDone: boolean;
  pauseOnProblem: boolean;
}
export interface Progress {
  version: typeof VERSION;
  /** Attempts on each level, oldest first. The key is the scenario and the level, such as video-streaming/launch. */
  attempts: Record<string, Attempt[]>;
  /** The design each level was last passed with, because the next level can start from it. */
  designs: Record<string, Design>;
  settings: Settings;
}

const defaults: Settings = { guideDone: false, pauseOnProblem: true };
const fresh: Progress = { version: VERSION, attempts: {}, designs: {}, settings: defaults };

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const isDesign = (value: unknown): value is Design =>
  isRecord(value) &&
  isRecord(value.parts) &&
  Object.values(value.parts).every(
    (part) =>
      isRecord(part) &&
      typeof part.kind === 'string' &&
      isRecord(part.settings) &&
      isRecord(part.position) &&
      typeof part.position.x === 'number' &&
      typeof part.position.y === 'number',
  ) &&
  Array.isArray(value.connections) &&
  value.connections.every((link) => isRecord(link) && typeof link.from === 'string' && typeof link.to === 'string');

/** Reads saved progress of any version. Version 1 had no version number and knew only one level. */
export function readProgress(saved: unknown): Progress {
  if (!isRecord(saved)) return fresh;
  const old = !('version' in saved);
  const attempts = old ? { 'video-streaming/launch': saved.levelOne } : saved.attempts;
  const settings = old ? { guideDone: saved.guideDone, pauseOnProblem: saved.pauseOnProblem } : saved.settings;
  const chosen = isRecord(settings) ? settings : {};
  return {
    version: VERSION,
    attempts: Object.fromEntries(
      Object.entries(isRecord(attempts) ? attempts : {}).filter((entry): entry is [string, Attempt[]] => Array.isArray(entry[1])),
    ),
    designs: Object.fromEntries(
      Object.entries(isRecord(saved.designs) ? saved.designs : {}).filter((entry): entry is [string, Design] => isDesign(entry[1])),
    ),
    settings: {
      guideDone: typeof chosen.guideDone === 'boolean' ? chosen.guideDone : defaults.guideDone,
      pauseOnProblem: typeof chosen.pauseOnProblem === 'boolean' ? chosen.pauseOnProblem : defaults.pauseOnProblem,
    },
  };
}

export function loadProgress(): Progress {
  try {
    return readProgress(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return fresh;
  }
}

function save(next: Progress): Progress {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private windows can refuse storage. Losing progress is better than losing the run.
  }
  return next;
}

const keyOf = (scenario: string, level: string) => `${scenario}/${level}`;

/** Saves a run. The design is kept only when the run passed. */
export function addAttempt(scenario: string, level: string, attempt: Attempt, design: Design): Progress {
  const progress = loadProgress();
  const attempts = { ...progress.attempts, [keyOf(scenario, level)]: [...attemptsOn(progress, scenario, level), attempt] };
  const designs = attempt.stars > 0 ? { ...progress.designs, [keyOf(scenario, level)]: design } : progress.designs;
  return save({ ...progress, attempts, designs });
}

export function changeSettings(change: Partial<Settings>): Progress {
  const progress = loadProgress();
  return save({ ...progress, settings: { ...progress.settings, ...change } });
}

export const clearAttempts = () => save({ ...loadProgress(), attempts: {}, designs: {} });

export const attemptsOn = (progress: Progress, scenario: string, level: string): Attempt[] =>
  progress.attempts[keyOf(scenario, level)] ?? [];

export const designFrom = (progress: Progress, scenario: string, level: string): Design | undefined =>
  progress.designs[keyOf(scenario, level)];

/** The most stars earned on each level, added up. */
export const starsOn = (progress: Progress, scenario: string, levels: string[]) =>
  levels.reduce((sum, level) => sum + (bestAttempt(attemptsOn(progress, scenario, level))?.stars ?? 0), 0);

export const countAttempts = (progress: Progress) =>
  Object.values(progress.attempts).reduce((total, attempts) => total + attempts.length, 0);

export const bestAttempt = (attempts: Attempt[]) =>
  attempts.reduce<Attempt | null>((top, attempt) => (top && top.score >= attempt.score ? top : attempt), null);
