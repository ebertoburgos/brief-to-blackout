import type { IconName } from '../components/Icon';

/** One level as the menus show it. */
export interface LevelInfo {
  /** Part of the level's address and of saved progress, so it never changes, even if levels are reordered. */
  id: string;
  number: number;
  playable?: boolean;
  name: string;
  chapter: string;
  /** From 1 to 5. */
  difficulty: number;
  situation: string;
  teaches: string;
  unlocks: string[];
}

export interface Scenario {
  /** Part of the scenario's address and of saved progress, so it never changes. The folder has the same name. */
  id: string;
  /** Lower numbers come first in the menu. */
  order: number;
  icon: IconName;
  name: string;
  /** What the client wants, in one sentence. */
  need: string;
  challenge: string;
  /** Empty while the scenario is only announced. */
  levels: LevelInfo[];
}

export const difficultyNames = ['Easy', 'Medium', 'Challenging', 'Hard', 'Expert'];
