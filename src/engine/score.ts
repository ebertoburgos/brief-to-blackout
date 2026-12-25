import type { Design } from './design';
import { judgeTargets } from './judge';
import type { LevelRules } from './level';
import { FIRST_RUN } from './plan';
import type { Run } from './run';

export const POINTS = 100;
const MAX_FAILURE_POINTS = 300;

export interface ScoreLine {
  text: string;
  points: number;
}
export interface Score {
  total: number;
  stars: number;
  lines: ScoreLine[];
  /** Whether the first design met each target. */
  requirements: Record<string, boolean>;
  brokenSeconds: number;
}

/** Every target, every problem and the budget earn the same. */
export const maxScore = ({ targets, plan }: LevelRules) => POINTS * (targets.length + plan(FIRST_RUN).events.length + 1);

/**
 * The points for one, two and three stars. The second star is halfway between the others,
 * and the third moves up in a level where passing takes nearly as much.
 */
export const starLevels = (level: LevelRules) => {
  const pass = level.pass ?? 0.5;
  const three = Math.min(0.97, Math.max(0.875, pass + 0.15));
  return [pass, (pass + three) / 2, three].map((share) => Math.round((share * maxScore(level)) / 10) * 10);
};

export function scoreRun(level: LevelRules, run: Run, firstDesign: Design, hints: number): Score {
  const lines: ScoreLine[] = [];
  const requirements = judgeTargets(level, firstDesign);
  for (const { id, requirement } of level.targets) {
    const met = requirements[id];
    lines.push({ text: `${requirement}: ${met ? 'met' : 'not met'} by your first design`, points: met ? POINTS : 0 });
  }

  const outcomes = { handled: ['handled in time', POINTS], late: ['fixed late', 40], missed: ['missed', -POINTS] } as const;
  for (const { kind, outcome } of run.moments) {
    const [text, points] = outcomes[outcome];
    lines.push({ text: `${level.problems[kind]}: ${text}`, points });
  }

  const over = Math.ceil(Math.max(0, (run.averageCost / level.budget - 1) * 100) - 1e-6);
  lines.push(over === 0 ? { text: 'Finished within budget', points: POINTS } : { text: `${over}% over budget`, points: -10 * over });

  const brokenSeconds = run.seconds.filter((second) => second.breaches.length > 0).length;
  if (brokenSeconds > 0) {
    lines.push({
      text: `${brokenSeconds} ${brokenSeconds === 1 ? 'second' : 'seconds'} with a broken target`,
      points: -Math.min(MAX_FAILURE_POINTS, 5 * brokenSeconds),
    });
  }
  for (const text of level.wrongParts(run.target)) lines.push({ text, points: -50 });
  const paidHints = hints - 1;
  if (paidHints > 0) lines.push({ text: `${hints} hints used, the first one free`, points: -25 * paidHints });

  const total = lines.reduce((sum, line) => sum + line.points, 0);
  return { total, stars: starLevels(level).filter((points) => total >= points).length, lines, requirements, brokenSeconds };
}
