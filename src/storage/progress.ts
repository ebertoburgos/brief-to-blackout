/** Progress lives in this browser only. If storage is blocked, the game still works but forgets. */
const KEY = 'brief-to-blackout';

export interface Attempt {
  code: string;
  score: number;
  stars: number;
  cost: number;
  slowestMs: number;
}
export interface Progress {
  levelOne: Attempt[];
  guideDone: boolean;
  pauseOnProblem: boolean;
}

const fresh: Progress = { levelOne: [], guideDone: false, pauseOnProblem: true };

export function loadProgress(): Progress {
  try {
    return { ...fresh, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return fresh;
  }
}

export function saveProgress(change: Partial<Progress>): Progress {
  const next = { ...loadProgress(), ...change };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private windows can refuse storage. Losing progress is better than losing the run.
  }
  return next;
}

export const bestAttempt = (attempts: Attempt[]) =>
  attempts.reduce<Attempt | null>((top, attempt) => (top && top.score >= attempt.score ? top : attempt), null);
