import { levels } from './levels/levels';
import { scenarios } from './levels/scenarios';
import { FIRST_RUN } from './simulation/scenario';

/** Where the address bar can point to. The part after # works on any web host without extra setup. */
export type Route =
  | { page: 'title' }
  | { page: 'scenarios' }
  /** The level map, with the details of one level shown. */
  | { page: 'map'; level: string }
  /** The playable level. The code decides the order of its problems. */
  | { page: 'level'; code: string };

// One scenario has levels so far. Routes will name their scenario once a second one does.
const scenario = scenarios.find((candidate) => candidate.playable)!;
const playable = levels.find((level) => level.playable)!;

export function addressOf(route: Route): string {
  switch (route.page) {
    case 'title':
      return '#/';
    case 'scenarios':
      return '#/scenarios';
    case 'map':
      return route.level === playable.id ? `#/${scenario.id}` : `#/${scenario.id}/${route.level}`;
    case 'level':
      return `#/${scenario.id}/${playable.id}${route.code === FIRST_RUN ? '' : `/run-${route.code}`}`;
  }
}

/** Reads an address. One that makes no sense leads to the nearest menu. */
export function routeFrom(address: string): Route {
  const [scenarioId, levelId, run] = address.replace(/^#?\/?/, '').split('/');
  if (!scenarioId) return { page: 'title' };
  if (scenarioId !== scenario.id) return { page: 'scenarios' };

  const level = levels.find(({ id }) => id === levelId);
  if (!level) return { page: 'map', level: playable.id };
  if (!level.playable) return { page: 'map', level: level.id };
  return { page: 'level', code: run?.match(/^run-([a-z0-9]{5})$/i)?.[1].toUpperCase() ?? FIRST_RUN };
}

export function pageTitle(route: Route): string {
  const game = 'Brief to Blackout';
  if (route.page === 'level') return `${playable.name}, ${scenario.name} · ${game}`;
  if (route.page === 'map') return `${scenario.name} · ${game}`;
  return route.page === 'scenarios' ? `Scenarios · ${game}` : game;
}
