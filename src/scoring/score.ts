import { has, type Design } from '../design/design';
import type { EdgeCase } from '../simulation/scenario';
import type { Simulation } from '../simulation/simulation';
import { judgeRequirements, type Requirement } from '../simulation/judge';

export const MAX_SCORE = 800;
export const starLevels = [400, 550, 700] as const;
const MAX_FAILURE_POINTS = 300;

export interface ScoreLine {
  text: string;
  points: number;
}
export interface Score {
  total: number;
  stars: number;
  lines: ScoreLine[];
  requirements: Record<Requirement, boolean>;
  brokenSeconds: number;
}

export const requirementNames: Record<Requirement, string> = {
  errors: 'Errors under 1%',
  speed: 'Pages within 300 ms',
  kept: 'Nothing lost in a restart',
  search: 'Support searches within 1 second',
};
export const edgeCaseNames: Record<EdgeCase, string> = {
  restart: 'Server restart',
  popularVideo: 'Very popular film',
  fullDatabase: 'Fast-growing watch history',
};

/** Components that do a job they are unsuited to, or that could be removed without changing anything. */
export function wrongComponents(design: Design): string[] {
  const { app, database } = design.settings;
  const wrong: string[] = [];
  if (has(design, 'storage') && app.videos !== 'storage') wrong.push('File storage: not used');
  if (has(design, 'database')) {
    if (app.accounts !== 'database' && app.videos !== 'database') wrong.push('Database: not used');
    if (app.videos === 'database') wrong.push('Database: used for video files');
    else if (app.accounts === 'database' && database.type === 'keyValue') wrong.push('Key-value database: used for searches');
  }
  return wrong;
}

export function scoreRun(simulation: Simulation, firstDesign: Design, budget: number, hints: number): Score {
  const lines: ScoreLine[] = [];
  const requirements = judgeRequirements(firstDesign);
  for (const [requirement, met] of Object.entries(requirements) as [Requirement, boolean][]) {
    lines.push({ text: `${requirementNames[requirement]}: ${met ? 'met' : 'not met'} by your first design`, points: met ? 100 : 0 });
  }

  const outcomes = { handled: ['handled in time', 100], late: ['fixed late', 40], missed: ['missed', -100] } as const;
  for (const { kind, outcome } of simulation.moments) {
    const [text, points] = outcomes[outcome];
    lines.push({ text: `${edgeCaseNames[kind]}: ${text}`, points });
  }

  const cost = simulation.averageCost;
  const over = Math.ceil(Math.max(0, (cost / budget - 1) * 100) - 1e-6);
  lines.push(
    over === 0
      ? { text: 'Finished within budget', points: 100 }
      : { text: `${over}% over budget`, points: -10 * over },
  );

  const brokenSeconds = simulation.seconds.filter((second) => second.breaches.length > 0).length;
  if (brokenSeconds > 0) {
    lines.push({
      text: `${brokenSeconds} ${brokenSeconds === 1 ? 'second' : 'seconds'} with a broken target`,
      points: -Math.min(MAX_FAILURE_POINTS, 5 * brokenSeconds),
    });
  }
  for (const text of wrongComponents(simulation.target)) lines.push({ text, points: -50 });
  const paidHints = hints - 1;
  if (paidHints > 0) lines.push({ text: `${hints} hints used, the first one free`, points: -25 * paidHints });

  const total = lines.reduce((sum, line) => sum + line.points, 0);
  return { total, stars: starLevels.filter((level) => total >= level).length, lines, requirements, brokenSeconds };
}

