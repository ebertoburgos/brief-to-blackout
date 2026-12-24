import { FIRST_RUN } from './engine/plan';
import { firstPlayable, scenarios } from './scenarios';

/** Where the address bar can point to. The part after # works on any web host without extra setup. */
export type Route =
  | { page: 'title' }
  | { page: 'scenarios' }
  /** The level map of a scenario, with the details of one level shown. */
  | { page: 'map'; scenario: string; level: string }
  /** A playable level. The code decides the order of its problems. */
  | { page: 'level'; scenario: string; level: string; code: string };

const find = (scenarioId: string, levelId?: string) => {
  const scenario = scenarios.find(({ id }) => id === scenarioId);
  return { scenario, level: scenario?.levels.find(({ id }) => id === levelId) };
};

/** Ends the address of a level's place on the map, so that it differs from the level itself. */
const MAP = 'map';

export function addressOf(route: Route): string {
  switch (route.page) {
    case 'title':
      return '#/';
    case 'scenarios':
      return '#/scenarios';
    case 'map': {
      const { scenario } = find(route.scenario);
      return `#/${route.scenario}${scenario && firstPlayable(scenario)?.id === route.level ? '' : `/${route.level}/${MAP}`}`;
    }
    case 'level':
      return `#/${route.scenario}/${route.level}${route.code === FIRST_RUN ? '' : `/run-${route.code}`}`;
  }
}

/** Reads an address. One that makes no sense leads to the nearest menu. */
export function routeFrom(address: string): Route {
  const [scenarioId, levelId, run] = address.replace(/^#?\/?/, '').split('/');
  if (!scenarioId) return { page: 'title' };
  const { scenario, level } = find(scenarioId, levelId);
  const first = scenario && (firstPlayable(scenario) ?? scenario.levels[0]);
  if (!first) return { page: 'scenarios' };
  if (!level?.load || run === MAP) return { page: 'map', scenario: scenarioId, level: (level ?? first).id };
  const code = run?.match(/^run-([a-z0-9]{5})$/i)?.[1].toUpperCase() ?? FIRST_RUN;
  return { page: 'level', scenario: scenarioId, level: level.id, code };
}

export function pageTitle(route: Route): string {
  const game = 'Brief to Blackout';
  if (route.page === 'title') return game;
  if (route.page === 'scenarios') return `Scenarios · ${game}`;
  const { scenario, level } = find(route.scenario, route.level);
  return [route.page === 'level' && `${level?.name}, `, scenario?.name, ` · ${game}`].filter(Boolean).join('');
}
