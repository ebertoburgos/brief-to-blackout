import { cache } from '../../../../components/cache';
import { database } from '../../../../components/database';
import { fileStorage } from '../../../../components/file-storage';
import { loadBalancer } from '../../../../components/load-balancer';
import { monitoring } from '../../../../components/monitoring';
import {
  cdn,
  globalRouter,
  readReplica,
  regionField,
  regionNames,
  type CdnSettings,
  type Region,
  type ReplicaSettings,
} from '../../../../components/regions';
import { changeFeed, searchIndex } from '../../../../components/search-index';
import { server, type Size } from '../../../../components/server';
import { users } from '../../../../components/users';
import type { Check, Kit, Settings } from '../../../../engine/component';
import { connected, has, isComplete, partsOf, settingsOf, type Design } from '../../../../engine/design';
import { load, milliseconds, percent, type Metrics, type Signal } from '../../../../engine/signal';
import { way } from '../../../../engine/wiring';
import { addLinks, copyLinks, putInFront, reachable } from '../../site';

export interface GlobalMetrics extends Metrics {
  startMs: number;
  searchMs: number;
  serverLoad: number;
  databaseLoad: number;
  /** The share of all requests that the CDN answers. */
  cdnShare: number;
  /** How far copies of the data are behind, in seconds. */
  copyAge: number;
  indexAge: number;
}
export interface ServerSettings extends Settings {
  size: Size;
  region: Region;
  /** Where people read their own changes. */
  ownChanges: 'nearest' | 'main';
}

export const PEAK_REQUESTS = 6000;
export const limits = { speedMs: 300, startMs: 2000, searchMs: 1000, indexAge: 60, copyAge: 10 };

/** On average, an index that is updated every night is half a day behind. */
export const NIGHTLY_AGE = 12 * 3600;

export const age = (seconds: number) => (seconds >= 3600 ? `${Math.round(seconds / 3600)} h` : `${Math.round(seconds)} s`);
export const startTime = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

const signals: Record<string, Signal<GlobalMetrics>> = {
  speed: {
    name: 'Page speed, slowest continent',
    short: 'Pages',
    on: 'viewers',
    value: (m) => m.speedMs,
    text: (m) => milliseconds(m.speedMs),
    limit: () => limits.speedMs,
  },
  start: {
    name: 'Time until a video starts',
    short: 'Starts in',
    on: 'viewers',
    value: (m) => m.startMs,
    text: (m) => startTime(m.startMs),
    limit: () => limits.startMs,
  },
  search: {
    name: 'Search speed',
    short: 'Searches',
    on: 'viewers',
    value: (m) => m.searchMs,
    text: (m) => milliseconds(m.searchMs),
    limit: () => limits.searchMs,
  },
  serverLoad: load('Server load, busiest region', 'Load', 'app', (m) => m.serverLoad),
  databaseLoad: load('Database load', 'Load', 'database', (m) => m.databaseLoad),
  cdnShare: { name: 'Answered by the CDN', short: 'Answers', on: 'cdn', value: (m) => m.cdnShare, text: (m) => percent(m.cdnShare) },
  copyAge: {
    name: 'Delay of the copies',
    short: 'Behind',
    on: 'replica',
    value: (m) => m.copyAge,
    text: (m) => age(m.copyAge),
    limit: () => limits.copyAge,
  },
  indexAge: {
    name: 'Delay of the search index',
    short: 'Behind',
    on: 'searchIndex',
    value: (m) => Math.min(m.indexAge, 2 * limits.indexAge),
    text: (m) => age(m.indexAge),
    limit: () => limits.indexAge,
  },
};

const appServer = server({
  limit: 6,
  spot: { x: 410, y: 120 },
  defaults: { region: 'europe', ownChanges: 'nearest' },
  fields: [
    regionField(5),
    {
      type: 'select',
      key: 'ownChanges',
      label: 'People read their own changes from',
      changing: 'Changing the server',
      seconds: 2,
      choices: () => [
        { value: 'nearest', name: 'The nearest copy' },
        { value: 'main', name: 'The main database' },
      ],
    },
  ],
});

export const kit: Kit = {
  components: {
    viewers: users('Viewers', 'People on three continents, about as many on each. All requests start here.', '60,000 at once'),
    router: globalRouter(),
    cdn: cdn(),
    balancer: loadBalancer(),
    app: {
      ...appServer,
      describe: ({ size, region }) => `Size ${size}, ${regionNames[region as Region]}`,
      facts: (settings) => appServer.facts!(settings, PEAK_REQUESTS),
    },
    cache: cache(),
    database: database({
      summary: 'Holds records, such as accounts and the list of videos. The main one is in Europe.',
      chooserTitle: 'Choose a database for accounts and the list of videos',
      types: ['relational', 'document', 'keyValue', 'columnar'],
      sends: true,
      spot: { x: 620, y: 160 },
    }),
    replica: readReplica({ limit: 2 }),
    changeFeed: changeFeed(),
    searchIndex: searchIndex(),
    storage: fileStorage({ summary: 'Holds the videos, in Europe.', describe: () => 'Videos, Europe', spot: { x: 620, y: 280 } }),
    monitoring: monitoring(['speed', 'start', 'search']),
  },
  signals,
  ways: [
    way('viewers', 'router', 'all requests'),
    way('viewers', 'cdn', 'the requests for files'),
    way('viewers', 'balancer', 'all requests'),
    way('viewers', 'app', 'all requests'),
    way('router', 'balancer', 'the requests of one region'),
    way('router', 'app', 'the requests of one region'),
    way('balancer', 'app', 'a share of the requests'),
    way('cdn', 'storage', 'files that it does not have yet'),
    way('app', 'database', 'accounts and the list of videos'),
    way('app', 'replica', 'questions that only read', 'taken'),
    way('app', 'cache', 'recent answers', 'optional'),
    way('app', 'searchIndex', 'searches by title'),
    way('app', 'storage', 'the videos'),
    way('database', 'replica', 'a copy of every change', 'taken'),
    way('database', 'changeFeed', 'every change', 'taken'),
    way('changeFeed', 'searchIndex', 'every change'),
  ],
  connected(design, { from, to }) {
    const kind = design.parts[to].kind;
    if (from === 'viewers' && kind === 'router') return putInFront(design, to, ['cdn']);
    if (from === 'viewers' && kind === 'cdn' && has(design, 'storage')) return addLinks(design, [[to, 'storage']]);
    if (kind === 'app' && ['balancer', 'router'].includes(from)) return copyLinks(design, to);
    if (design.parts[from].kind === 'app' && ['searchIndex', 'replica', 'cache'].includes(kind))
      return addLinks(design, reachable(design).map((id): [string, string] => [id, to]));
    return design;
  },
  holdsData: (design, id) => ['database', 'storage'].includes(id) && design.connections.some((link) => link.to === id),
  check,
};

export const serverOf = (design: Design, id: string) => design.parts[id].settings as ServerSettings;
export const usesCdn = (design: Design) => connected(design, 'viewers', 'cdn') && connected(design, 'cdn', 'storage');
export const cdnKeepsPages = (design: Design) => usesCdn(design) && settingsOf<CdnSettings>(kit, design, 'cdn').keeps === 'pages';
export const usesRouter = (design: Design) => connected(design, 'viewers', 'router');
export const usesIndex = (design: Design) => reachable(design).some((id) => connected(design, id, 'searchIndex'));
export const indexIsFed = (design: Design) => connected(design, 'database', 'changeFeed') && connected(design, 'changeFeed', 'searchIndex');
/** Copies of the database that work: filled by the main one, and read by a server. */
export const replicas = (design: Design) =>
  partsOf(design, 'replica').filter((id) => connected(design, 'database', id) && reachable(design).some((app) => connected(design, app, id)));
export const replicaRegions = (design: Design) => replicas(design).map((id) => (design.parts[id].settings as ReplicaSettings).region);

function check(design: Design): Check {
  const servers = reachable(design);
  if (partsOf(design, 'app').length === 0) return { blocking: true, text: 'Viewers need a server that answers them' };
  if (servers.length === 0) return { blocking: true, text: 'Viewers cannot reach a server yet' };
  if (!has(design, 'database')) return { blocking: true, text: 'Your servers need a database for accounts and the list of videos' };
  if (!isComplete(kit, design, 'database')) return { blocking: true, text: 'Choose a type for your database' };
  if (!has(design, 'storage')) return { blocking: true, text: 'Your site needs file storage for the videos' };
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
  if (partsOf(design, 'replica').some((id) => !connected(design, 'database', id)))
    return { blocking: false, text: 'A replica gets no data from the database' };
  if (has(design, 'changeFeed') && !indexIsFed(design)) return { blocking: false, text: 'Your change feed does not lead anywhere yet' };
  const unused = Object.keys(design.parts).find(
    (id) => kit.components[design.parts[id].kind].rank !== undefined && id !== 'viewers' && !design.connections.some((link) => link.to === id),
  );
  if (unused) return { blocking: false, text: `Nothing is connected to your ${kit.components[design.parts[unused].kind].name}` };
  return { blocking: false, text: 'Everything is connected' };
}
