import { describe, expect, test } from 'vitest';
import { addressOf, routeFrom, type Route } from '../src/routes';
import { FIRST_RUN } from '../src/simulation/scenario';

describe('addresses', () => {
  const routes: Route[] = [
    { page: 'title' },
    { page: 'scenarios' },
    { page: 'map', level: 'launch' },
    { page: 'map', level: 'every-play-counts' },
    { page: 'level', code: FIRST_RUN },
    { page: 'level', code: 'K3M7P' },
  ];
  test('lead back to the screen they came from', () => {
    for (const route of routes) expect(routeFrom(addressOf(route))).toEqual(route);
    expect(new Set(routes.map(addressOf)).size).toBe(routes.length);
  });

  test('that make no sense lead to the nearest screen', () => {
    expect(routeFrom('')).toEqual({ page: 'title' });
    expect(routeFrom('#/no-such-scenario/launch')).toEqual({ page: 'scenarios' });
    expect(routeFrom('#/video-streaming/no-such-level')).toEqual({ page: 'map', level: 'launch' });
    expect(routeFrom('#/video-streaming/launch/run-?')).toEqual({ page: 'level', code: FIRST_RUN });
  });
});
