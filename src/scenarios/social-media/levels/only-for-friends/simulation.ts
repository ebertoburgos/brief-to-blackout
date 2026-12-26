import { scraper } from '../../../../components/attacks';
import { SERVER_REQUESTS } from '../../../../components/server-group';
import { setting } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { slowdown } from '../../../../engine/flow';
import { IncidentRun, type Incident } from '../../../../engine/incidents';
import type { RunPlan } from '../../../../engine/plan';
import { TIMEOUT_MS } from '../../../../engine/signal';
import { databaseLoad } from '../../network';
import { checksEachTime, FEEDS, follows, get, goneFrom, isSigned, kit, limits, SEARCHES, usesCache, usesSearch, type PrivateMetrics } from './kit';

const OTHER = 2000;
const CACHE_HITS = 0.95;

/** Nothing here is about size. Copies of a post are in five places, and each has to know who may see it. */
export class PrivateRun extends IncidentRun<PrivateMetrics> {
  protected readonly complaintTexts = {
    speed: '“It used to be quicker, before you made everything so safe.”',
    private: '“My boss has seen the photos of my birthday. They were only for friends!”',
    gone: '“I deleted that photo this morning. Why can everybody still find it?”',
    block: '“I blocked him, and he answered to my next post.”',
  };

  protected readonly incidents: Record<string, Incident> = {
    sharedAddress: {
      on: 'cdn',
      title: 'Private photos are on a public page',
      detail: 'Somebody copied the addresses of photos that were only for friends. Whoever has such an address can open it, without an account.',
      seenBy: ['leaks'],
      warning: 8,
      exposed: () => !isSigned(this.live),
      detour: { name: 'Ask that page to remove the addresses', seconds: 15, result: 'They have removed them. Three other pages have copied them.' },
      answers: [{ action: 'newAddresses', name: 'Give all private photos a new address', seconds: 20 }],
      changes: () => setting(this.target, 'cdn', { address: 'signed' }, 'Make each address for one person, for one minute'),
    },
    feedStops: {
      on: 'changes',
      title: 'Deleted posts come back',
      detail: 'Your change feed has stopped, and nothing has failed. The copies no longer hear what was deleted, so they still show it.',
      seenBy: ['gone'],
      warning: 10,
      exposed: () => (['feeds', 'search'] as const).some((copy) => follows(this.live, copy)),
      hurts: () => this.metrics.goneSeconds > limits.goneSeconds,
      detour: { name: 'Remove the reported posts by hand', seconds: 14, result: 'Those are gone. A thousand others were deleted meanwhile.' },
      answers: [{ action: 'continueFeed', name: 'Start it again from the place where it stopped', seconds: 7 }],
    },
    wrongAudience: {
      on: 'app',
      title: 'A release shows private posts to strangers',
      detail: 'A developer released code that an AI assistant had tidied up. It removed a check that looked as if nobody needed it. The first server has it already, and the others are next.',
      seenBy: ['leaks'],
      warning: 16,
      detour: { name: 'Ask people to look at their settings', seconds: 12, result: 'Their settings are right. Your servers do not read them anymore.' },
      answers: [
        { action: 'oldRelease', name: 'Go back to the version before the release', seconds: 9 },
        { action: 'hidePrivate', name: 'Hide everything that is not public, until it is repaired', seconds: 4, price: 'friends miss posts for a while' },
      ],
    },
    bigCleanUp: {
      on: 'database',
      title: 'Somebody deletes everything they ever wrote',
      detail: 'It is a news page with two million posts and photos. Your system deletes them all at once, and the database has no time for anybody else.',
      seenBy: ['databaseLoad', 'speed'],
      warning: 10,
      detour: { name: 'Add more servers', seconds: 12, result: 'They wait for the same database.' },
      answers: [{ action: 'smallSteps', name: 'Hide it all now, and delete it in small steps', seconds: 7 }],
    },
    scraper: scraper({
      on: 'app',
      title: 'Somebody copies all public profiles',
      detail: 'One account opens thousands of profiles a minute, with names, photos and home towns. Nobody reads that fast.',
      seenBy: ['serverLoad', 'speed'],
      hurts: () => this.metrics.serverLoad >= 0.95 || this.metrics.speedMs > limits.speedMs,
    }),
  };

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  private get gone() {
    return goneFrom(this.live, this.striking('feedStops') ? this.strikingFor('feedStops') * 10 : 0);
  }

  protected advance() {}

  protected measure(): PrivateMetrics {
    const { live } = this;
    const busy = Math.min(1, 0.6 + this.time / 75);
    const copying = this.striking('scraper') ? 1 + Math.min(1, this.strikingFor('scraper') / 10) : 1;
    const requests = (FEEDS + OTHER) * busy * copying;
    const serverLoad = (requests * (checksEachTime(live) ? 1.15 : 1)) / (get<number>(live, 'app', 'count') * SERVER_REQUESTS);
    const checks = checksEachTime(live) ? FEEDS * busy * copying : 0;
    const full =
      databaseLoad(kit, live, 'database', {
        reads: 200 + checks * (usesCache(live) ? 1 - CACHE_HITS : 1),
        writes: 100,
        searches: usesSearch(live) ? 0 : SEARCHES * busy,
      }) + (this.striking('bigCleanUp') ? 1.1 : 0);
    const { feeds, search, photos } = this.gone;
    return {
      requests,
      speedMs: Math.min(TIMEOUT_MS, 30 + 1.4 * (25 * slowdown(serverLoad) + 15 * slowdown(full))),
      errorRate: 0,
      goneSeconds: Math.max(feeds, search, photos),
      leaks: (this.striking('sharedAddress') ? 0.02 : 0) + (this.striking('wrongAudience') ? 0.3 : 0),
      serverLoad,
      databaseLoad: full,
    };
  }

  protected breaches() {
    const { speedMs, goneSeconds, leaks } = this.metrics;
    return [
      speedMs > limits.speedMs && 'speed',
      leaks > 0 && 'private',
      goneSeconds > limits.goneSeconds && 'gone',
      // Once, somebody blocks a person who has their posts in the feed already.
      this.time > 15 && this.time < 30 && this.gone.feeds > limits.blockSeconds && 'block',
    ].filter((breach) => breach !== false);
  }
  protected feelings(breaches: string[]) {
    return breaches;
  }
}
