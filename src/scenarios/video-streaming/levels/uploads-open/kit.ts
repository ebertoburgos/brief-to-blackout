import { apiGateway, type GatewaySettings } from '../../../../components/api-gateway';
import { cache } from '../../../../components/cache';
import { database } from '../../../../components/database';
import { fileStorage } from '../../../../components/file-storage';
import { loadBalancer } from '../../../../components/load-balancer';
import { monitoring } from '../../../../components/monitoring';
import { failedJobs, queue } from '../../../../components/queue';
import { server } from '../../../../components/server';
import { users } from '../../../../components/users';
import { workers } from '../../../../components/workers';
import type { Check, Kit } from '../../../../engine/component';
import { connected, has, isComplete, partsOf, settingsOf, type Design } from '../../../../engine/design';
import { load, milliseconds, type Metrics, type Signal } from '../../../../engine/signal';
import { way } from '../../../../engine/wiring';

export interface UploadMetrics extends Metrics {
  /** How long most creators wait until their video can be watched. */
  readySeconds: number;
  serverLoad: number;
  databaseLoad: number;
  waitingJobs: number;
  workers: number;
  workersDown: number;
}

export const PEAK_REQUESTS = 5000;
export const ENCODES_PER_WORKER = 10;
export const limits = { speedMs: 300, errorRate: 0.01, readySeconds: 60 };
/** Longer waits than this are not told apart. */
export const LONGEST_WAIT = 600;

export const seconds = (value: number) => (value >= LONGEST_WAIT ? 'over 10 min' : `${Math.round(value)} s`);

const signals: Record<string, Signal<UploadMetrics>> = {
  speed: { name: 'Page speed', short: 'Pages', on: 'viewers', value: (m) => m.speedMs, text: (m) => milliseconds(m.speedMs), limit: () => limits.speedMs },
  errors: {
    name: 'Errors',
    short: 'Errors',
    on: 'viewers',
    value: (m) => m.errorRate,
    text: (m) => `${(m.errorRate * 100).toFixed(1)}%`,
    limit: () => limits.errorRate,
  },
  ready: {
    name: 'Time until a video is ready',
    short: 'Ready in',
    on: 'viewers',
    value: (m) => m.readySeconds,
    text: (m) => seconds(m.readySeconds),
    limit: () => limits.readySeconds,
  },
  serverLoad: load('Server load', 'Load', 'app', (m) => m.serverLoad),
  databaseLoad: load('Database load', 'Load', 'database', (m) => m.databaseLoad),
  waiting: {
    name: 'Jobs waiting',
    short: 'Waiting',
    on: 'queue',
    value: (m) => m.waitingJobs,
    text: (m) => Math.round(m.waitingJobs).toLocaleString('en'),
    limit: () => 200,
  },
  // The chart shows how many workers are down, so one worker down is over the limit.
  workers: {
    name: 'Workers running',
    short: 'Running',
    on: 'worker',
    value: (m) => m.workersDown,
    text: (m) => `${m.workers - m.workersDown} of ${m.workers}`,
    limit: () => 0.5,
  },
};

const appServer = server({ limit: 4, spot: { x: 410, y: 120 } });

export const kit: Kit = {
  components: {
    viewers: users('Viewers and creators', 'The people who watch and upload. All requests start here.', '50,000 at once'),
    gateway: apiGateway({ limitName: '10 uploads an hour' }),
    balancer: loadBalancer(),
    // The estimate of this level is about encoding, so the server compares itself with the requests in the brief.
    app: { ...appServer, facts: (settings) => appServer.facts!(settings, PEAK_REQUESTS) },
    cache: cache(),
    database: database({
      summary: 'Holds records, such as accounts and the list of videos.',
      chooserTitle: 'Choose a database for accounts and the list of videos',
      types: ['relational', 'document', 'keyValue', 'columnar'],
      spot: { x: 620, y: 160 },
    }),
    storage: fileStorage({ summary: 'Holds the videos and sends them straight to viewers.', describe: () => 'Videos', spot: { x: 620, y: 280 } }),
    queue: queue({ turns: 'Each creator in turn' }),
    worker: workers({
      name: 'Encoding workers',
      summary: 'Turn an uploaded video into versions for phones, laptops and televisions, and save them in file storage.',
      counts: [4, 8, 10, 12, 14, 16],
      facts: ({ count }, estimate) => [
        { name: 'Work on', value: `${(count as number) * ENCODES_PER_WORKER} videos at once` },
        ...(estimate === null ? [] : [{ name: 'You expect', value: `${estimate} at once` }]),
      ],
    }),
    failedJobs: failedJobs(),
    monitoring: monitoring(['speed', 'errors', 'ready']),
  },
  signals,
  ways: [
    way('viewers', 'gateway', 'all requests and uploads'),
    way('viewers', 'balancer', 'all requests'),
    way('viewers', 'app', 'all requests'),
    way('gateway', 'balancer', 'the requests it lets through'),
    way('gateway', 'app', 'the requests it lets through'),
    way('balancer', 'app', 'a share of the requests'),
    way('app', 'database', 'accounts and the list of videos'),
    way('app', 'storage', 'the videos'),
    way('app', 'cache', 'recent answers', 'optional'),
    way('app', 'queue', 'a job for each upload'),
    way('app', 'worker', 'each upload, directly'),
    way('queue', 'worker', 'the next job', 'needed'),
    way('queue', 'failedJobs', 'jobs that failed too often'),
    way('worker', 'storage', 'the finished videos'),
  ],
  connected(design, { from, to }) {
    const links = design.connections;
    const add = (pairs: [string, string][]) => ({
      ...design,
      connections: [...links, ...pairs.filter(([a, b]) => !connected(design, a, b)).map(([a, b]) => ({ from: a, to: b }))],
    });
    // A gateway goes in front of whatever viewers reached before.
    if (from === 'viewers' && to === 'gateway') {
      const behind = links.filter((link) => link.from === 'viewers' && link.to !== 'gateway').map((link) => link.to);
      const rest = links.filter((link) => link.from !== 'viewers' || link.to === 'gateway');
      const missing = behind.filter((id) => !connected(design, 'gateway', id)).map((id) => ({ from: 'gateway', to: id }));
      return { ...design, connections: [...rest, ...missing] };
    }
    // Servers behind the balancer are copies, so they all use the same things.
    if (from === 'balancer') {
      const used = links.filter((link) => link.from !== to && design.parts[link.from].kind === 'app').map((link) => link.to);
      return add([...new Set(used)].map((id) => [to, id]));
    }
    // Workers are of no use when they cannot save the result.
    const save: [string, string][] = to === 'worker' && has(design, 'storage') ? [['worker', 'storage']] : [];
    if (design.parts[from].kind === 'app' && ['queue', 'worker', 'cache'].includes(to))
      return add([...reachable(design).map((id): [string, string] => [id, to]), ...save]);
    return add(save);
  },
  holdsData: (design, id) => ['database', 'storage', 'queue'].includes(id) && design.connections.some((link) => link.to === id),
  check,
};

/** What viewers reach first: the gateway if there is one in front, or else their own lines. */
const entrance = (design: Design) => (connected(design, 'viewers', 'gateway') ? 'gateway' : 'viewers');

/** The servers that viewers can reach. */
export function reachable(design: Design): string[] {
  const first = entrance(design);
  const servers = partsOf(design, 'app');
  if (connected(design, first, 'balancer')) {
    const behind = servers.filter((id) => connected(design, 'balancer', id));
    if (behind.length > 0) return behind;
  }
  // Without a balancer, viewers only know one address.
  return servers.filter((id) => connected(design, first, id)).slice(0, 1);
}

/** True when no upload gets past the limit for each creator. */
export const limitsCreators = (design: Design) =>
  entrance(design) === 'gateway' &&
  settingsOf<GatewaySettings>(kit, design, 'gateway').perUser === 'limited' &&
  !design.connections.some((link) => link.from === 'viewers' && link.to !== 'gateway');

/** Where videos are encoded: on the servers themselves, on workers that the servers wait for, or through a queue. */
export function encodesOn(design: Design): 'servers' | 'workers' | 'queue' {
  const servers = reachable(design);
  if (servers.some((id) => connected(design, id, 'queue'))) return 'queue';
  return servers.some((id) => connected(design, id, 'worker')) ? 'workers' : 'servers';
}

/** Workers that get jobs and can save the result. */
export const workersWork = (design: Design) =>
  has(design, 'worker') &&
  connected(design, 'worker', 'storage') &&
  (encodesOn(design) === 'workers' || (encodesOn(design) === 'queue' && connected(design, 'queue', 'worker')));

function check(design: Design): Check {
  const servers = reachable(design);
  if (partsOf(design, 'app').length === 0) return { blocking: true, text: 'Viewers need a server that answers them' };
  if (servers.length === 0) return { blocking: true, text: 'Viewers cannot reach a server yet' };
  if (!has(design, 'database')) return { blocking: true, text: 'Your servers need a database for accounts and the list of videos' };
  if (!isComplete(kit, design, 'database')) return { blocking: true, text: 'Choose a type for your database' };
  if (!has(design, 'storage')) return { blocking: true, text: 'Your servers need file storage for the videos' };
  for (const store of ['database', 'storage']) {
    if (servers.some((id) => !connected(design, id, store)))
      return { blocking: false, text: `A server is not connected to your ${store === 'storage' ? 'file storage' : 'database'}` };
  }
  const spare = partsOf(design, 'app').filter((id) => !servers.includes(id));
  if (!has(design, 'balancer') && spare.some((id) => design.connections.some((link) => link.to === id)))
    return { blocking: false, text: 'Only one server gets requests. Sharing them between servers needs a load balancer' };
  if (spare.length > 0) return { blocking: false, text: 'Viewers cannot reach all of your servers' };
  if (has(design, 'cache') && servers.some((id) => connected(design, id, 'cache')) && servers.some((id) => !connected(design, id, 'cache')))
    return { blocking: false, text: 'A server is not connected to your cache' };
  if (entrance(design) === 'gateway' && design.connections.some((link) => link.from === 'viewers' && link.to !== 'gateway'))
    return { blocking: false, text: 'Some requests go around your API gateway' };
  if (has(design, 'queue') && !connected(design, 'queue', 'worker')) return { blocking: false, text: 'No worker takes jobs from your queue' };
  if (has(design, 'worker') && !connected(design, 'worker', 'storage'))
    return { blocking: false, text: 'Your workers cannot save videos in file storage' };
  const unused = Object.keys(design.parts).find(
    (id) => kit.components[design.parts[id].kind].rank !== undefined && id !== 'viewers' && !design.connections.some((link) => link.to === id),
  );
  if (unused) return { blocking: false, text: `Nothing is connected to your ${kit.components[design.parts[unused].kind].name.toLowerCase()}` };
  return { blocking: false, text: 'Everything is connected' };
}
