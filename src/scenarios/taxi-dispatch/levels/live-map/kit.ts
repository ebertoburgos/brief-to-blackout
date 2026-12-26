import { choice } from '../../../../components/choice';
import { connectionServers } from '../../../../components/connections';
import { database } from '../../../../components/database';
import { locationIndex } from '../../../../components/location-index';
import { monitoring } from '../../../../components/monitoring';
import { topic } from '../../../../components/topic';
import { users } from '../../../../components/users';
import { addLinks, checkWiring } from '../../../../engine/building';
import type { Kit } from '../../../../engine/component';
import { connected, has, type Design } from '../../../../engine/design';
import { load, type Metrics, type Signal } from '../../../../engine/signal';
import { way } from '../../../../engine/wiring';
import { dispatchServers, failedSignal, matchSignal, reader, withoutSpace } from '../../city';

export interface MapMetrics extends Metrics {
  /** Seconds between a taxi that moves and the map that shows it. */
  mapDelay: number;
  serverLoad: number;
  linesLoad: number;
  databaseLoad: number;
}

export const DRIVERS = 6000;
export const RIDERS = 30_000;
/** How many phones one connection server can keep a line open to. */
export const PER_MACHINE = 10_000;
export const SERVERS = [2, 3, 4, 6, 8, 10];
export const LINES = [2, 3, 4, 6, 8];
export const limits = { speedMs: 2000, errorRate: 0.01, mapDelay: 5 };

const signals: Record<string, Signal<MapMetrics>> = {
  map: {
    name: 'Delay of the map',
    short: 'Map',
    on: 'riders',
    value: (m) => m.mapDelay,
    text: (m) => (m.mapDelay >= 60 ? 'standing still' : `${m.mapDelay.toFixed(0)} s behind`),
    limit: () => limits.mapDelay,
  },
  speed: matchSignal(limits.speedMs),
  errors: failedSignal(limits.errorRate),
  serverLoad: load('Server load', 'Load', 'app', (m) => m.serverLoad),
  linesLoad: load('Open lines, compared to what fits', 'Lines', 'connections', (m) => m.linesLoad),
  databaseLoad: load('Database load', 'Load', 'database', (m) => m.databaseLoad),
};

export const kit: Kit = {
  components: {
    riders: users('Riders', 'They have ordered a taxi, and look at the map until it is there.', '30,000 with the map open', { spot: { x: 0, y: 40 } }),
    drivers: users('Drivers', 'Each driver’s phone sends its position every 4 seconds.', '6,000 on the road', { icon: 'vehicles', spot: { x: 0, y: 240 } }),
    app: dispatchServers(SERVERS, {
      spot: { x: 210, y: 220 },
      defaults: { ask: 'often' },
      fields: [choice('ask', 'A phone without an open line asks where the taxi is', { often: 'Every 2 seconds', seldom: 'Every 10 seconds' })],
    }),
    index: locationIndex({ spot: { x: 430, y: 240 } }),
    database: withoutSpace(
      database({
        summary: 'Holds records, such as rides, riders and payments.',
        chooserTitle: 'Choose a database for rides and payments',
        spot: { x: 430, y: 360 },
      }),
    ),
    topic: topic({ describe: () => 'Taxis that moved', spot: { x: 430, y: 120 } }),
    connections: connectionServers({
      counts: LINES,
      facts: ({ count }) => [
        { name: 'One machine', value: `Lines to ${PER_MACHINE.toLocaleString('en')} phones` },
        { name: 'Together', value: `${((count as number) * PER_MACHINE).toLocaleString('en')} phones` },
      ],
    }),
    monitoring: monitoring(['map', 'speed', 'errors'], { spot: { x: 0, y: 400 } }),
  },
  signals,
  ways: [
    way('riders', 'app', 'the requests for a taxi'),
    way('drivers', 'app', 'the positions of the taxis'),
    way('app', 'index', 'the positions of the taxis'),
    way('app', 'database', 'rides and payments'),
    way('app', 'topic', 'the news that a taxi moved'),
    way('app', 'connections', 'the news that a taxi moved'),
    way('topic', 'connections', 'the news that a taxi moved'),
    way('riders', 'connections', 'the open lines to the phones', 'needed'),
  ],
  connected: (design, { to }) => (to === 'connections' && !connected(design, 'riders', 'connections') ? addLinks(design, [['riders', 'connections']]) : design),
  holdsData: (design, id) => ['index', 'database'].includes(id) && connected(design, 'app', id),
  check(design) {
    const check = checkWiring(kit, design, [
      { link: ['riders', 'app'], text: 'Riders cannot reach your servers yet' },
      { link: ['drivers', 'app'], text: 'Drivers cannot send their position' },
      { link: ['app', 'index'], text: 'Your servers have no place for positions' },
      { link: ['app', 'database'], text: 'Your servers need a database to save rides' },
    ]);
    if (check.blocking) return check;
    if (connected(design, 'app', 'topic') && connected(design, 'app', 'connections')) return { blocking: false, text: 'Your servers send the same news twice, also around the topic' };
    if (has(design, 'connections') && !pushes(design)) return { blocking: false, text: 'Nobody tells the connection servers that a taxi moved' };
    return check;
  },
};

export const get = reader(kit);
/** How a position reaches a rider without being asked for: over a topic, from each server to each machine, or not at all. */
export const pushes = (design: Design): 'topic' | 'direct' | undefined => {
  if (!connected(design, 'riders', 'connections')) return undefined;
  if (connected(design, 'app', 'connections')) return 'direct';
  return connected(design, 'app', 'topic') && connected(design, 'topic', 'connections') ? 'topic' : undefined;
};
/** Whether the other machines have room for the phones of one that stops, and the phones come back calmly. */
export const survivesLoss = (design: Design) =>
  !pushes(design) || (get(design, 'connections', 'back') === 'spread' && (get<number>(design, 'connections', 'count') - 1) * PER_MACHINE >= RIDERS);
