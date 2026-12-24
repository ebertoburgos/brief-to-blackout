import { describe, expect, test } from 'vitest';
import { addressOf, routeFrom, type Route } from '../src/routes';
import { FIRST_RUN } from '../src/engine/plan';

describe('addresses', () => {
  const routes: Route[] = [
    { page: 'title' },
    { page: 'scenarios' },
    { page: 'map', scenario: 'video-streaming', level: 'launch' },
    { page: 'map', scenario: 'video-streaming', level: 'every-play-counts' },
    { page: 'level', scenario: 'video-streaming', level: 'launch', code: FIRST_RUN },
    { page: 'level', scenario: 'video-streaming', level: 'launch', code: 'K3M7P' },
  ];
  test('lead back to the screen they came from', () => {
    for (const route of routes) expect(routeFrom(addressOf(route))).toEqual(route);
    expect(new Set(routes.map(addressOf)).size).toBe(routes.length);
  });

  test('that make no sense lead to the nearest screen', () => {
    expect(routeFrom('')).toEqual({ page: 'title' });
    expect(routeFrom('#/trading-exchange/launch')).toEqual({ page: 'scenarios' });
    expect(routeFrom('#/no-such-scenario/launch')).toEqual({ page: 'scenarios' });
    expect(routeFrom('#/video-streaming/no-such-level')).toEqual({ page: 'map', scenario: 'video-streaming', level: 'launch' });
    expect(routeFrom('#/video-streaming/launch/run-?')).toEqual({ page: 'level', scenario: 'video-streaming', level: 'launch', code: FIRST_RUN });
  });
});
