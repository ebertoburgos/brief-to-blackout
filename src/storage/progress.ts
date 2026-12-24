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
  settings: Settings;
}

const defaults: Settings = { guideDone: false, pauseOnProblem: true };
const fresh: Progress = { version: VERSION, attempts: {}, settings: defaults };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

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

export function addAttempt(scenario: string, level: string, attempt: Attempt): Progress {
  const progress = loadProgress();
  const attempts = { ...progress.attempts, [keyOf(scenario, level)]: [...attemptsOn(progress, scenario, level), attempt] };
  return save({ ...progress, attempts });
}

export function changeSettings(change: Partial<Settings>): Progress {
  const progress = loadProgress();
  return save({ ...progress, settings: { ...progress.settings, ...change } });
}

export const clearAttempts = () => save({ ...loadProgress(), attempts: {} });

export const attemptsOn = (progress: Progress, scenario: string, level: string): Attempt[] =>
  progress.attempts[keyOf(scenario, level)] ?? [];

/** The most stars earned on each level, added up. */
export const starsOn = (progress: Progress, scenario: string, levels: string[]) =>
  levels.reduce((sum, level) => sum + (bestAttempt(attemptsOn(progress, scenario, level))?.stars ?? 0), 0);

export const countAttempts = (progress: Progress) =>
  Object.values(progress.attempts).reduce((total, attempts) => total + attempts.length, 0);

export const bestAttempt = (attempts: Attempt[]) =>
  attempts.reduce<Attempt | null>((top, attempt) => (top && top.score >= attempt.score ? top : attempt), null);
