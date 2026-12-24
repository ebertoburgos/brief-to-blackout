import { createContext, useContext } from 'react';
import type { Level } from '../engine/level';
import type { LevelInfo, Scenario } from '../scenarios/format';

/** The level being played, with its place in the menus. */
export interface OpenLevel {
  scenario: Scenario;
  info: LevelInfo;
  level: Level;
}

export const OpenLevelContext = createContext<OpenLevel | null>(null);

/** Every screen inside a level gets its content from here, so none of them knows which level it shows. */
export function useOpenLevel(): OpenLevel {
  const open = useContext(OpenLevelContext);
  if (!open) throw new Error('This screen only works inside a level');
  return open;
}
export const useLevel = () => useOpenLevel().level;
