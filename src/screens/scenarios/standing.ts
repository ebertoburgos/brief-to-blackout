import { difficultyNames, type LevelInfo, type Scenario } from '../../scenarios/format';
import { attemptsOn, starsOn, type Progress } from '../../storage/progress';

/** What a scenario offers, and how far this player has come. Levels that cannot be played yet are not counted. */
export function standing(progress: Progress, scenario: Scenario) {
  const playable = scenario.levels.filter((level) => level.load);
  const starsFor = (level: LevelInfo) => starsOn(progress, scenario.id, [level.id]);
  const difficulties = playable.map((level) => level.difficulty);
  const easiest = difficultyNames[Math.min(...difficulties) - 1];
  const hardest = difficultyNames[Math.max(...difficulties) - 1];
  return {
    levels: playable.length,
    difficulty: easiest === hardest ? easiest : `${easiest} to ${hardest}`,
    played: playable.some((level) => attemptsOn(progress, scenario.id, level.id).length > 0),
    passed: playable.filter((level) => starsFor(level) > 0).length,
    stars: playable.reduce((sum, level) => sum + starsFor(level), 0),
    /** The first level that is not passed yet. */
    next: playable.find((level) => starsFor(level) === 0),
  };
}
