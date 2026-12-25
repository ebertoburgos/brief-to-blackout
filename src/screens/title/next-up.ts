import { FIRST_RUN } from '../../engine/plan';
import type { LevelInfo, Scenario } from '../../scenarios/format';
import type { DraftPlace } from '../../storage/draft';
import type { Progress } from '../../storage/progress';
import { standing } from '../scenarios/standing';

export interface NextUp {
  scenario: Scenario;
  info: LevelInfo;
  /** The code of a level that is waiting where the player left it. Without it, the level has not been started. */
  code?: string;
}

/** Where Continue leads: the level that was left open, or else the next one of a scenario the player has started. */
export function nextUp(progress: Progress, scenarios: Scenario[], left?: DraftPlace): NextUp | undefined {
  if (left) {
    const scenario = scenarios.find(({ id }) => id === left.scenario);
    const info = scenario?.levels.find(({ id }) => id === left.level);
    if (scenario && info?.load) return { scenario, info, code: left.code };
  }
  for (const scenario of scenarios) {
    const { played, next } = standing(progress, scenario);
    if (played && next) return { scenario, info: next };
  }
  return undefined;
}

export const isSurprise = ({ code }: NextUp) => code !== undefined && code !== FIRST_RUN;
