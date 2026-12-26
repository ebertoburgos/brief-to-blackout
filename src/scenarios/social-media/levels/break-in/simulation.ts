import { flood, injectedCommand, insider, leakedKey, ransom, scraper, stolenPasswords } from '../../../../components/attacks';
import { SERVER_REQUESTS } from '../../../../components/server-group';
import { setting } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { served, slowdown } from '../../../../engine/flow';
import { IncidentRun, type Incident } from '../../../../engine/incidents';
import type { RunPlan } from '../../../../engine/plan';
import { TIMEOUT_MS } from '../../../../engine/signal';
import { databaseLoad } from '../../network';
import {
  absorbs,
  blocks,
  get,
  hasBackups,
  hasVault,
  keepsLog,
  kit,
  limitsEach,
  REQUESTS,
  secondProof,
  shortTickets,
  usesSignIn,
  type BreakInMetrics,
} from './kit';

const ROBOTS = 45_000;
const COPYING = 8000;

/** The traffic is the same as every day. The difference is who sends it. */
export class BreakInRun extends IncidentRun<BreakInMetrics> {
  protected readonly complaintTexts = {
    private: '“A stranger called me by my name, and knew where I live.”',
    up: '“I have been trying to get in for ten minutes.”',
    tell: '“Was my account among them? Why can you not tell me?”',
    out: '“I changed my password, and he is still writing to my friends!”',
  };

  protected readonly incidents: Record<string, Incident> = {
    passwords: stolenPasswords({
      on: 'app',
      seenBy: ['wrongPasswords', 'stolen'],
      warning: () => (usesSignIn(this.live) && get(this.live, 'signIn', 'tries') === 'five' ? 28 : 18),
      exposed: () => !secondProof(this.live),
      detour: { name: 'Ask everybody to choose a longer password', seconds: 10, result: 'A few people did. The stolen ones still work for all the others.' },
      changes: () => (usesSignIn(this.live) ? setting(this.target, 'signIn', { proof: 'second' }, 'Ask for a code on the phone on each new device', '$0.40 more per hour') : []),
    }),
    search: injectedCommand({
      on: 'database',
      seenBy: ['stolen'],
      warning: () => (blocks(this.live) ? 30 : 18),
    }),
    key: leakedKey({
      on: 'database',
      seenBy: ['stolen'],
      hasVault: () => hasVault(this.live),
      exposed: () => !(hasVault(this.live) && get(this.live, 'vault', 'change') === 'day'),
    }),
    robots: flood({
      on: 'app',
      seenBy: ['serverLoad', 'errors'],
      warning: 16,
      exposed: () => !absorbs(this.live),
      hurts: () => this.metrics.serverLoad >= 0.95,
      changes: () => (connectedFirewall(this.live) ? setting(this.target, 'firewall', { flood: 'absorb' }, 'Let the web firewall take them in', '$1.20 more per hour') : []),
    }),
    copies: scraper({
      on: 'app',
      title: 'Somebody is copying all profiles',
      detail: 'One account opens thousands of profiles a minute, one after the other. Next week, they will be for sale.',
      seenBy: ['stolen', 'serverLoad'],
      warning: 16,
      exposed: () => !limitsEach(this.live),
      changes: () => setting(this.target, 'gateway', { perUser: 'limited' }, 'Limit how many pages each account can open'),
    }),
    oldAccount: insider({ on: 'database', seenBy: ['stolen'], warning: 16, hasLog: () => 'log' in this.live.parts }),
    locked: ransom({ on: 'database', seenBy: ['errors', 'databaseLoad'], hasBackups: () => hasBackups(this.live) }),
  };

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  protected advance() {}

  protected measure(): BreakInMetrics {
    const { live } = this;
    const busy = Math.min(1, 0.6 + this.time / 75);
    const robots = this.striking('robots') ? ROBOTS * Math.min(1, this.strikingFor('robots') / 5) : 0;
    const copying = this.striking('copies') ? COPYING : 0;
    const guessing = this.active('passwords') && !secondProof(live) && !this.solved('passwords');
    const requests = REQUESTS * busy + robots + copying + (guessing ? 800 : 0);
    const serverLoad = requests / (get<number>(live, 'app', 'count') * SERVER_REQUESTS);
    const full = databaseLoad(kit, live, 'database', { reads: 600 * busy + copying * 0.05, writes: 150, searches: 20 });

    // Servers that can read everything also give away everything.
    const rights = get(live, 'app', 'rights') === 'all' ? 1 : 0.1;
    const stolen =
      (this.striking('passwords') ? 40 : 0) +
      (this.striking('search') ? 9000 * rights : 0) +
      (this.striking('key') ? 5000 * rights : 0) +
      (this.striking('copies') ? 300 : 0) +
      (this.striking('oldAccount') ? 60 : 0);
    const lockedOut = this.striking('locked') ? 0.9 : 0;

    return {
      requests,
      speedMs: Math.min(TIMEOUT_MS, 40 + 30 * slowdown(serverLoad) + 20 * slowdown(full)),
      errorRate: 1 - served(serverLoad) * served(full) * (1 - lockedOut),
      wrongPasswords: guessing ? 0.7 : 0.04,
      stolen,
      serverLoad,
      databaseLoad: full,
    };
  }

  protected breaches() {
    const { errorRate, stolen } = this.metrics;
    // Once, the police ask about one stolen phone, and whose data was seen with it.
    const asked = this.time > 12 && this.time < 27;
    return [
      stolen > 0 && 'private',
      errorRate > 0.01 && 'up',
      asked && !keepsLog(this.live) && 'tell',
      asked && !shortTickets(this.live) && 'out',
    ].filter((breach) => breach !== false);
  }
  protected feelings(breaches: string[]) {
    return breaches;
  }
}

const connectedFirewall = (design: Design) => design.connections.some(({ to }) => to === 'firewall');
