import { databaseSizes, databaseTypes, type DatabaseSettings } from '../../../../components/database';
import { HOME, regions, roundTripMs, type Region } from '../../../../components/regions';
import { serverSizes } from '../../../../components/server';
import { configure, connected, settingsOf, type Design } from '../../../../engine/design';
import { served, slowdown } from '../../../../engine/flow';
import { IncidentRun, type Incident } from '../../../../engine/incidents';
import type { RunPlan } from '../../../../engine/plan';
import type { Fix } from '../../../../engine/run';
import { TIMEOUT_MS } from '../../../../engine/signal';
import { reachable } from '../../site';
import {
  cdnKeepsPages,
  indexIsFed,
  kit,
  limits,
  NIGHTLY_AGE,
  PEAK_REQUESTS,
  replicaRegions,
  replicas,
  serverOf,
  usesCdn,
  usesIndex,
  usesRouter,
  type GlobalMetrics,
  type ServerSettings,
} from './kit';

const SHARE = { browse: 0.7, save: 0.1, search: 0.02, video: 0.18 };
const CACHE_HITS = 0.9;
/** The share of page views that the CDN answers when it keeps pages. */
const CDN_PAGE_HITS = 0.85;
/** Looking for words in 100,000 titles is this much more work than support looking up an account. */
const TITLE_SEARCH = 6;
/** A new connection takes this many round trips before the page arrives. The CDN takes the first ones close to the viewer. */
const TRIPS = { connect: 2, page: 1, data: 2 };
const START_MS = { cdn: 700, near: 900, far: 3600, overloaded: 5000 };
const OWN_COPY_AGE = 1;

/** Viewers on three continents, and copies of the site and its data that are never quite the same age. */
export class GlobalRun extends IncidentRun<GlobalMetrics> {
  protected readonly complaintTexts = {
    down: '“The whole site is gone.”',
    slow: '“Every page takes ages here.”',
    start: '“The video keeps loading and never starts.”',
    search: '“I can’t find a film that my friend is watching right now.”',
    own: '“I changed the title of my video, and the old one came back.”',
    removed: '“You took my video down, and people can still watch it.”',
    licence: '“This film is not released in my country. Why can I see it?”',
  };

  protected readonly incidents: Record<string, Incident> = {
    oldTitle: {
      on: 'app',
      title: 'Creators do not see their own changes',
      detail: 'The copies are half a minute behind. A creator saves a new title, reloads the page and gets the old one.',
      seenBy: ['copyAge', 'speed', 'databaseLoad'],
      exposed: () => this.readsOwnFromCopies(),
      answers: [],
      changes: () => [this.readOwnFromMain()],
    },
    removedFilm: {
      on: 'cdn',
      title: 'A film must disappear now',
      detail: 'A creator took a video down for legal reasons. It is gone from file storage, but the CDN still has copies all over the world.',
      seenBy: ['cdnShare', 'start', 'speed'],
      warning: 20,
      exposed: () => usesCdn(this.live),
      answers: [{ action: 'clearFilm', name: 'Clear this film from the CDN', seconds: 5 }],
    },
    staleSearch: {
      on: 'searchIndex',
      title: 'The search index gets no new films',
      detail: 'Its updates stopped, with no error anywhere. Searches still work, but newer films are missing from the results.',
      seenBy: ['indexAge'],
      exposed: () => usesIndex(this.live),
      hurts: () => this.metrics.indexAge > limits.indexAge,
      answers: [
        { action: 'restartFeed', name: 'Start the updates again and catch up', seconds: 6 },
        { action: 'rebuildIndex', name: 'Build the index again from the database', seconds: 25 },
      ],
    },
    carelessRelease: {
      on: 'cdn',
      title: 'The CDN is losing its copies',
      detail: 'A developer released code that an AI assistant wrote. It marks every page and video as “do not store”, so the copies run out one by one, and then everything comes from Europe.',
      seenBy: ['cdnShare', 'start', 'serverLoad', 'speed'],
      warning: 18,
      exposed: () => usesCdn(this.live),
      hurts: () => this.metrics.startMs > limits.startMs || this.metrics.speedMs > limits.speedMs,
      answers: [{ action: 'oldRelease', name: 'Go back to the version before the release', seconds: 8 }],
    },
    lostLink: {
      on: 'viewers',
      title: 'The connection to Asia is failing',
      detail: 'A cable under the sea is damaged, and more and more data gets lost on the way.',
      seenBy: ['speed', 'start'],
      warning: 20,
      answers: [{ action: 'otherRoute', name: 'Send Asia through another cable', seconds: 10 }],
    },
    licence: {
      on: 'cdn',
      title: 'The CDN shows films in the wrong country',
      detail: 'Some films may only be shown on one continent. The CDN keeps one copy for everyone, whoever asked first.',
      seenBy: ['cdnShare', 'start', 'speed'],
      warning: 20,
      exposed: () => usesCdn(this.live),
      answers: [{ action: 'perCountry', name: 'Keep a separate copy for each country', seconds: 6 }],
    },
  };

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  private readsOwnFromCopies() {
    const copies = replicas(this.live).length > 0 || cdnKeepsPages(this.live);
    return copies && reachable(this.live).some((id) => serverOf(this.live, id).ownChanges === 'nearest');
  }
  private readOwnFromMain(): Fix {
    const servers = reachable(this.target);
    return {
      name: 'Read your own changes from the main database',
      cost: '2 s, free. Slower for a moment after each change',
      used: servers.every((id) => serverOf(this.target, id).ownChanges === 'main'),
      change: (design) => servers.reduce((next, id) => configure(next, id, { ownChanges: 'main' } satisfies Partial<ServerSettings>), design),
    };
  }

  protected advance() {}

  protected measure(): GlobalMetrics {
    const { live } = this;
    const { size, type } = settingsOf<DatabaseSettings>(kit, live, 'database');
    const info = databaseTypes[type ?? 'relational'];
    const requests = PEAK_REQUESTS * Math.min(1, 0.4 + (0.6 * this.time) / 45);
    const servers = reachable(live);
    const cdnWorks = usesCdn(live) && !this.striking('carelessRelease');
    const pageHits = cdnWorks && cdnKeepsPages(live) ? CDN_PAGE_HITS : 0;
    const browse = SHARE.browse * (1 - pageHits);
    const cdnShare = SHARE.browse * pageHits + (cdnWorks ? SHARE.video : 0);
    const perContinent = (requests * (browse + SHARE.save + SHARE.search + (cdnWorks ? 0 : SHARE.video))) / regions.length;

    // Each continent goes to its own servers if there is a router. Otherwise it is spread over all of them.
    const capacity = (region: Region) =>
      servers
        .filter((id) => serverOf(live, id).region === region)
        .reduce((sum, id) => sum + serverSizes.requestsPerSecond[serverOf(live, id).size], 0);
    const places = regions.filter((region) => capacity(region) > 0);
    const total = places.reduce((sum, region) => sum + capacity(region), 0);
    const goesTo = (from: Region) => (usesRouter(live) && places.includes(from) ? [from] : places);
    const work = Object.fromEntries(regions.map((region) => [region, 0])) as Record<Region, number>;
    for (const from of regions) {
      const open = goesTo(from);
      const room = open.reduce((sum, region) => sum + capacity(region), 0);
      for (const region of open) work[region] += (perContinent * capacity(region)) / room;
    }
    const loadOf = (region: Region) => work[region] / capacity(region);
    const serverLoad = total > 0 ? Math.max(...places.map(loadOf)) : 0;

    const copies = replicaRegions(live);
    const hits = servers.some((id) => connected(live, id, 'cache')) ? CACHE_HITS : 0;
    const wired = servers.every((id) => connected(live, id, 'database') && connected(live, id, 'storage'));
    const readsAtHome = places.filter((region) => !copies.includes(region)).reduce((sum, region) => sum + work[region], 0);
    const allWork = regions.reduce((sum, region) => sum + work[region], 0) || 1;
    const searches = usesIndex(live) ? 0 : requests * SHARE.search * info.searchCost * TITLE_SEARCH;
    const databaseWork =
      requests * SHARE.save * info.writeCost + requests * browse * (readsAtHome / allWork) * (1 - hits) * info.readCost + searches;
    const databaseLoad = databaseWork / databaseSizes.operationsPerSecond[size];

    const pageMs = (from: Region) => {
      const times = goesTo(from).map((region) => {
        const trip = region === from ? roundTripMs.near : roundTripMs.far;
        const connect = TRIPS.connect * (pageHits > 0 ? roundTripMs.near : trip);
        const data = region === HOME || copies.includes(region) ? 0 : TRIPS.data * roundTripMs.far;
        const thinking = 25 * slowdown(loadOf(region)) + 10 * slowdown(databaseLoad);
        return connect + TRIPS.page * trip + data + thinking * 1.4;
      });
      return Math.max(...times);
    };
    const cut = this.striking('lostLink');
    const reached = total > 0;
    const answered = served(serverLoad) * (1 - (1 - SHARE.video) * (1 - served(databaseLoad))) * (wired ? 1 : 0.5) * (cut ? 2 / 3 : 1);
    const farSearch = Math.max(...regions.map((from) => (goesTo(from).includes(from) ? roundTripMs.near : roundTripMs.far)));

    return {
      requests,
      speedMs: reached && !cut && wired ? Math.min(TIMEOUT_MS, Math.max(...regions.map(pageMs))) : TIMEOUT_MS,
      errorRate: reached ? 1 - answered : 1,
      startMs: cut || (usesCdn(live) && !cdnWorks) ? START_MS.overloaded : usesCdn(live) ? START_MS.cdn : START_MS.far,
      searchMs: reached
        ? Math.min(
            TIMEOUT_MS,
            3 * farSearch + (usesIndex(live) ? 90 : (info.searchMs * TITLE_SEARCH * slowdown(databaseLoad)) / databaseSizes.searchSpeed[size]) + 25 * slowdown(serverLoad),
          )
        : TIMEOUT_MS,
      serverLoad,
      databaseLoad,
      cdnShare,
      copyAge: this.active('oldTitle') && replicas(live).length > 0 ? Math.min(30, OWN_COPY_AGE + this.time - this.event('oldTitle')!.at) : OWN_COPY_AGE,
      indexAge: usesIndex(live) ? (indexIsFed(live) ? 2 + 2 * this.strikingFor('staleSearch') : NIGHTLY_AGE) : 0,
    };
  }

  protected breaches() {
    const { speedMs, startMs, searchMs, indexAge } = this.metrics;
    return [
      speedMs > limits.speedMs && 'speed',
      startMs > limits.startMs && 'start',
      (searchMs > limits.searchMs || indexAge > limits.indexAge) && 'search',
      this.striking('oldTitle') && 'own',
    ].filter((breach) => breach !== false);
  }

  protected feelings(breaches: string[]) {
    if (reachable(this.live).length === 0) return ['down'];
    const feeling = breaches.map((breach) => (breach === 'speed' ? 'slow' : breach));
    if (this.striking('removedFilm')) feeling.push('removed');
    if (this.striking('licence')) feeling.push('licence');
    return feeling;
  }
}
