import { serverSizes, type Size } from '../../../../components/server';
import { resizeDatabase } from '../../../../components/server-group';
import { setting } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { served, slowdown } from '../../../../engine/flow';
import { IncidentRun, type Incident } from '../../../../engine/incidents';
import type { RunPlan } from '../../../../engine/plan';
import { databaseLoad, GIVE_UP_MS } from '../../company';
import { get, kit, REQUESTS, type PaymentMetrics } from './kit';

/** How long the card company takes to answer. */
const CARD_MS = 1100;
const SEARCHES = 8;

/** A few payments at a time. Nothing is large here, but each one is somebody's money. */
export class PaymentRun extends IncidentRun<PaymentMetrics> {
  protected readonly complaintTexts = {
    speed: '“I have been looking at ‘Please wait’ for a minute. Did I pay?”',
    errors: '“It says that my payment failed. I just want a gnome!”',
    once: '“You took €40 from my card. Twice!”',
    find: '“Your support cannot find my payment. My bank can!”',
  };

  protected readonly incidents: Record<string, Incident> = {
    pressTwice: {
      on: 'app',
      title: 'Shoppers press Pay a second time',
      detail: 'The page is a little slow today, and nothing seems to happen. So people press again, and your server starts another payment for the same order.',
      seenBy: ['wrong'],
      warning: 15,
      exposed: () => get(this.live, 'app', 'press') === 'each',
      answers: [],
      changes: () => setting(this.target, 'app', { press: 'once' }, 'Show the payment that is under way for this order'),
    },
    release: {
      on: 'app',
      title: 'Your server calls the card company thousands of times',
      detail: 'A developer released code from an AI assistant. When a card is refused, it tries again at once, and never stops. The card company is about to block you.',
      seenBy: ['serverLoad', 'errors', 'speed'],
      warning: 18,
      answers: [{ action: 'oldRelease', name: 'Go back to the version before the release', seconds: 6 }],
    },
    noAnswer: {
      on: 'link',
      title: 'Some calls to the card company get no answer',
      detail: 'Did they take the money, and only the answer got lost? Or did they never hear you? Your link sends all of these payments again.',
      seenBy: ['wrong', 'errors'],
      warning: 15,
      exposed: () => get(this.live, 'link', 'id') === 'none' && get(this.live, 'link', 'retry') === 'again',
      answers: [],
      changes: () => [
        ...setting(this.target, 'link', { id: 'order' }, 'Send a payment number, so that they notice a repeat'),
        ...setting(this.target, 'link', { retry: 'ask' }, 'Ask what became of a payment, before you send it again'),
      ],
    },
    support: {
      on: 'database',
      title: 'Support searches for hundreds of payments',
      detail: 'A shop sent a wrong email to all of its customers. Everybody calls, and each call is a search by name or email.',
      seenBy: ['databaseLoad', 'speed', 'errors'],
      warning: 18,
      hurts: () => this.metrics.databaseLoad >= 0.95,
      answers: [{ action: 'recentOnly', name: 'Let support search the last 7 days only', seconds: 6 }],
      changes: () => resizeDatabase(kit, this.target, this.pending),
    },
    restart: {
      on: 'app',
      title: 'Your server restarts, in the middle of payments',
      detail: 'It asked the card company for the money, and stopped before it could save the answer. Your database knows nothing of these payments, so shoppers are asked to pay again.',
      seenBy: ['wrong', 'errors'],
      warning: 12,
      exposed: () => get(this.live, 'app', 'order') === 'charge',
      answers: [{ action: 'compareList', name: 'Compare with the list of the card company, and give back what is too much', seconds: 12 }],
      changes: () => setting(this.target, 'app', { order: 'save' }, 'Save each payment before you ask for the money'),
    },
    lostCent: {
      on: 'database',
      title: 'Some amounts are a cent too low',
      detail: 'An AI assistant wrote the code for discounts. It keeps amounts as decimal fractions, which a computer cannot hold exactly. €19.99 becomes €19.989999.',
      seenBy: ['wrong'],
      warning: 15,
      answers: [{ action: 'wholeCents', name: 'Count in whole cents, and correct the wrong amounts', seconds: 8 }],
    },
  };

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  protected advance() {}

  protected measure(): PaymentMetrics {
    const { live } = this;
    const busy = Math.min(1, 0.5 + this.time / 60);
    const loop = this.striking('release') ? 9 : 1;
    const serverLoad = (REQUESTS * busy * loop) / serverSizes.requestsPerSecond[get<Size>(live, 'app', 'size')];
    const full = databaseLoad(kit, live, 'database', {
      reads: 60 * busy,
      writes: 20 * busy,
      searches: SEARCHES * busy * (this.striking('support') ? 5 : 1),
    });
    const wrong =
      (this.striking('pressTwice') ? 12 : 0) + (this.striking('noAnswer') ? 5 : 0) + (this.striking('restart') ? 4 : 0) + (this.striking('lostCent') ? 30 : 0);
    // A company that is called too often refuses good payments as well.
    const refused = this.striking('release') ? 0.4 : 0;
    return {
      requests: REQUESTS * busy * loop,
      speedMs: Math.min(GIVE_UP_MS, CARD_MS + 60 * slowdown(serverLoad) + 120 * slowdown(full)),
      errorRate: 1 - served(serverLoad) * served(full) * (1 - refused),
      wrong,
      serverLoad,
      databaseLoad: full,
    };
  }

  protected breaches() {
    const { speedMs, errorRate, wrong } = this.metrics;
    // Once, a shopper calls and only knows an email address.
    const call = this.time > 10 && this.time < 20;
    return [
      speedMs > 3000 && 'speed',
      errorRate > 0.01 && 'errors',
      wrong > 0 && 'once',
      call && get(this.live, 'database', 'type') === 'keyValue' && 'find',
    ].filter((breach) => breach !== false);
  }
  protected feelings(breaches: string[]) {
    return breaches;
  }
}
