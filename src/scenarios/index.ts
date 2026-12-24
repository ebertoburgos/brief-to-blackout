import type { LevelInfo, Scenario } from './format';

/** Every folder here with an index.ts is a scenario, so adding one needs no list to edit. The template is left out. */
const found = import.meta.glob<Scenario>(['./*/index.ts', '!./_template/index.ts'], { eager: true, import: 'default' });

export const scenarios = Object.values(found).sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));

export const firstPlayable = (scenario: Scenario): LevelInfo | undefined => scenario.levels.find((level) => level.load);
