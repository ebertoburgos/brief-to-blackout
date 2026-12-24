import { cache } from '../../../../components/cache';
import { database } from '../../../../components/database';
import { fileStorage } from '../../../../components/file-storage';
import { loadBalancer } from '../../../../components/load-balancer';
import { monitoring } from '../../../../components/monitoring';
import { server } from '../../../../components/server';
import { users } from '../../../../components/users';
import type { Check, Kit } from '../../../../engine/component';
import { connected, has, isComplete, partsOf, type Design } from '../../../../engine/design';
import { load, milliseconds, type Metrics, type Signal } from '../../../../engine/signal';
import { way } from '../../../../engine/wiring';
import { addLinks } from '../../site';

export interface CrowdMetrics extends Metrics {
  searchMs: number;
  serverLoad: number;
  servers: number;
  serversDown: number;
  databaseLoad: number;
  /** The share of page visits that the cache answers. */
  cacheHits: number;
  cacheMemory: number;
}

export const limits = { speedMs: 300, errorRate: 0.01, searchMs: 1000 };

const signals: Record<string, Signal<CrowdMetrics>> = {
  speed: { name: 'Page speed', short: 'Pages', on: 'viewers', value: (m) => m.speedMs, text: (m) => milliseconds(m.speedMs), limit: () => limits.speedMs },
  errors: {
    name: 'Errors',
    short: 'Errors',
    on: 'viewers',
    value: (m) => m.errorRate,
    text: (m) => `${(m.errorRate * 100).toFixed(1)}%`,
    limit: () => limits.errorRate,
  },
  traffic: {
    name: 'Requests',
    short: 'Requests',
    on: 'viewers',
    value: (m) => m.requests,
    text: (m) => `${Math.round(m.requests).toLocaleString('en')}/s`,
  },
  search: {
    name: 'Search speed',
    short: 'Searches',
    on: 'database',
    value: (m) => m.searchMs,
    text: (m) => milliseconds(m.searchMs),
    limit: () => limits.searchMs,
  },
  serverLoad: load('Server load', 'Load', 'app', (m) => m.serverLoad),
  // The chart shows how many servers are down, so one server down is over the limit.
  servers: {
    name: 'Servers running',
    short: 'Running',
    on: 'app',
    value: (m) => m.serversDown,
    text: (m) => `${m.servers - m.serversDown} of ${m.servers}`,
    limit: () => 0.5,
  },
  databaseLoad: load('Database load', 'Load', 'database', (m) => m.databaseLoad),
  cacheMemory: load('Cache memory', 'Memory', 'cache', (m) => m.cacheMemory),
};

export const kit: Kit = {
  components: {
    viewers: users('Viewers', 'The people using your app. All requests start here.', '20,000 at once'),
    balancer: loadBalancer(),
    app: server({ limit: 4, spot: { x: 410, y: 120 } }),
    cache: cache(),
    database: database({
      summary: 'Holds records, such as accounts and the list of films.',
      chooserTitle: 'Choose a database for accounts and the list of films',
      spot: { x: 620, y: 160 },
    }),
    storage: fileStorage({ summary: 'Holds the films and sends them straight to viewers.', describe: () => 'Films', spot: { x: 620, y: 280 } }),
    monitoring: monitoring(['speed', 'errors']),
  },
  signals,
  ways: [
    way('viewers', 'balancer', 'all requests'),
    way('viewers', 'app', 'all requests'),
    way('balancer', 'app', 'a share of the requests'),
    way('app', 'database', 'accounts and the list of films'),
    way('app', 'storage', 'the films'),
    way('app', 'cache', 'recent answers', 'optional'),
  ],
  /** Servers are copies of each other: they share a cache, and a new one behind the balancer uses the same stores as the others. */
  connected(design, { from, to }) {
    if (to === 'cache') return addLinks(design, reachable(design).map((id): [string, string] => [id, to]));
    if (from !== 'balancer') return design;
    const stores = design.connections.filter((link) => link.from !== to && link.from.startsWith('app')).map((link) => link.to);
    const copied = [...new Set(stores)].filter((store) => !connected(design, to, store)).map((store) => ({ from: to, to: store }));
    return { ...design, connections: [...design.connections, ...copied] };
  },
  /** Losing the last line to the database or the films would stop the app. */
  holdsData: (design, id) => (id === 'database' || id === 'storage') && design.connections.some((link) => link.to === id),
  check,
};

/** The servers that viewers can reach, and whether something shares the requests between them. */
export function reachable(design: Design): string[] {
  const servers = partsOf(design, 'app');
  if (connected(design, 'viewers', 'balancer')) {
    const behind = servers.filter((id) => connected(design, 'balancer', id));
    if (behind.length > 0) return behind;
  }
  // Without a balancer, viewers only know one address.
  return servers.filter((id) => connected(design, 'viewers', id)).slice(0, 1);
}

function check(design: Design): Check {
  const servers = reachable(design);
  if (partsOf(design, 'app').length === 0) return { blocking: true, text: 'Viewers need a server that answers them' };
  if (servers.length === 0) return { blocking: true, text: 'Viewers cannot reach a server yet' };
  if (!has(design, 'database')) return { blocking: true, text: 'Your servers need a database for accounts and the list of films' };
  if (!isComplete(kit, design, 'database')) return { blocking: true, text: 'Choose a type for your database' };
  if (!has(design, 'storage')) return { blocking: true, text: 'Your servers need file storage for the films' };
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
  if (has(design, 'cache') && !design.connections.some((link) => link.to === 'cache'))
    return { blocking: false, text: 'Your cache is not connected' };
  return { blocking: false, text: 'Everything is connected' };
}
