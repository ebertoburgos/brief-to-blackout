import { preparedAnswer } from '../../../../components/attacks';
import { databaseSizes } from '../../../../components/database';
import { SERVER_REQUESTS } from '../../../../components/server-group';
import { setting } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { slowdown } from '../../../../engine/flow';
import { IncidentRun, type Incident } from '../../../../engine/incidents';
import type { RunPlan } from '../../../../engine/plan';
import { TICKS_PER_SECOND } from '../../../../engine/run';
import { TIMEOUT_MS } from '../../../../engine/signal';
import { databaseLoad } from '../../company';
import { canCombine, get, kit, limits, LINES, onlyAdds, PAYMENTS, REQUESTS, usesCache, usesReplica, writesTogether, type BalanceMetrics } from './kit';

const QUESTIONS = 900;
/** One account can change this often each second, because each change waits for the one before it. */
const ONE_ACCOUNT = 140;
const LONGEST = 1200;

/** Money that has no owner for a second is a problem, even if it is a cent. */
export class BalanceRun extends IncidentRun<BalanceMetrics> {
  /** Payments that wait to be written. */
  private waiting = 0;

  protected readonly complaintTexts = {
    balance: '“I sold for $4,000 this morning. My balance says $120.”',
    explained: '“Your books are $612 short. Where is it?”',
    enough: '“You paid that shop twice, and now it is closed.”',
    past: '“The tax office wants my balance of 31 March. You do not know it?”',
  };

  protected readonly incidents: Record<string, Incident> = {
    halfWritten: {
      on: 'ledger',
      title: 'A server stopped between two lines',
      detail: 'The money came in, and the line for the shop was never written. It happens each time a server stops, and you have started to replace them all.',
      seenBy: ['unexplained'],
      warning: 12,
      exposed: () => !writesTogether(this.live),
      detour: { name: 'Get a larger ledger', seconds: 12, result: 'It writes faster, and still stops between two lines.' },
      answers: [{ action: 'addMissing', name: 'Look for payments without three lines, and write what is missing', seconds: 14 }],
      changes: () => (canCombine(this.live) ? setting(this.target, 'ledger', { together: 'once' }, 'Write the three lines together, or not at all') : []),
    },
    script: {
      on: 'ledger',
      title: 'A script is correcting your books',
      detail: 'A developer asked an AI assistant to clean up old payments. Its script found lines that it thought were wrong, and it is still finding more.',
      seenBy: ['unexplained'],
      warning: 12,
      detour: { name: 'Correct the amounts that look strange', seconds: 12, result: 'Now there are three versions: the old one, the one of the script, and yours.' },
      answers: [
        preparedAnswer('undoScript', () => onlyAdds(this.live), ['Stop it, and cancel each of its lines with a new one', 7], ['Stop it, and compare each balance with the copy of last night', 32]),
      ],
    },
    doubleOut: {
      on: 'app',
      title: 'A shop takes out the same $5,000 again and again',
      detail: 'It sends ten requests in the same second. Each one looks at the balance on the page, sees $5,000, and pays. The page learns about it a moment later.',
      seenBy: ['overdrawn'],
      warning: 10,
      exposed: () => get(this.live, 'app', 'balance') === 'page',
      detour: { name: 'Refresh the page more often', seconds: 10, result: 'Ten requests in one second are still faster.' },
      answers: [{ action: 'oneAtATime', name: 'Let a person release each payout, one at a time', seconds: 13 }],
      changes: () => setting(this.target, 'app', { balance: 'ledger' }, 'Look into the ledger, and lock the account for that moment'),
    },
    repeat: {
      on: 'app',
      title: 'Hundreds of payments are in the book twice',
      detail: 'The connection between two servers was slow, so messages were sent again. Your ledger wrote them down again, too.',
      seenBy: ['unexplained'],
      warning: 11,
      exposed: () => get(this.live, 'ledger', 'id') === 'none',
      detour: { name: 'Delete everything that looks the same', seconds: 12, result: 'Two people had bought the same $20 shirt. One of them is not in the book any more.' },
      answers: [{ action: 'cancelRepeats', name: 'Compare with the card company, and cancel each repeat with a new line', seconds: 13 }],
      changes: () => setting(this.target, 'ledger', { id: 'payment' }, 'Let the ledger refuse a payment number that it knows'),
    },
    rounding: {
      on: 'app',
      title: 'Your fees are $14 off, and it grows',
      detail: 'New code takes 3% of each item in a basket, and rounds each time. The customer pays 3% of the total, rounded once. The two are not the same.',
      seenBy: ['unexplained'],
      warning: 14,
      detour: { name: 'Round everything up', seconds: 10, result: 'It is still wrong, and now always in your favour. The shops have noticed.' },
      answers: [{ action: 'roundTotal', name: 'Round once, in the total, and give the last cent to one line', seconds: 8 }],
    },
    monthEnd: {
      on: 'shops',
      title: 'It is the first of the month',
      detail: 'Every shop opens its balance, and downloads all lines of the last month. That is three times as many questions as on other days.',
      seenBy: ['ledgerLoad', 'delay'],
      warning: 12,
      exposed: () => !usesCache(this.live),
      hurts: () => this.metrics.ledgerLoad >= 0.95 || this.metrics.delay > limits.delay,
      detour: { name: 'Add app servers', seconds: 10, result: 'They pass more questions on to the same place.' },
      answers: [{ action: 'sendOverviews', name: 'Make the overviews at night, and send each shop a link', seconds: 9 }],
    },
  };

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  private get busy() {
    return Math.min(0.94, 0.6 + this.time / 75);
  }
  private get loads() {
    const { live, busy } = this;
    const questions = QUESTIONS * busy * (this.striking('monthEnd') ? 3 : 1);
    const elsewhere = usesCache(live) || usesReplica(live);
    const busiest = get(live, 'ledger', 'busy');
    return {
      ledger: databaseLoad(kit, live, 'ledger', {
        writes: PAYMENTS * LINES * busy,
        reads: usesCache(live) ? questions * 0.1 : elsewhere ? 0 : questions,
        searches: 10,
      }),
      replica: usesReplica(live) && !usesCache(live) ? questions / databaseSizes.operationsPerSecond.L : 0,
      hot: (PAYMENTS * busy) / ONE_ACCOUNT / (busiest === 'split' ? 10 : busiest === 'groups' ? 40 : 1),
    };
  }

  protected advance() {
    const { ledger, replica, hot } = this.loads;
    const fullest = Math.max(ledger, hot, replica);
    const change = fullest > 1 ? PAYMENTS * (1 - 1 / fullest) : -PAYMENTS;
    this.waiting = Math.max(0, this.waiting + change / TICKS_PER_SECOND);
  }

  protected measure(): BalanceMetrics {
    const { live, busy } = this;
    const { ledger, replica, hot } = this.loads;
    const serverLoad = (REQUESTS * busy) / (get<number>(live, 'app', 'count') * SERVER_REQUESTS);
    const lag = usesCache(live) ? (get(live, 'cache', 'fresh') === 'minute' ? 30 : 0.5) : usesReplica(live) ? 1 : 0;
    // Without lines that belong together, a few payments are always half done.
    const always = canCombine(live) ? 0 : 60;
    return {
      requests: REQUESTS * busy,
      speedMs: Math.min(TIMEOUT_MS, 60 + 30 * slowdown(serverLoad) + 30 * slowdown(Math.max(ledger, replica))),
      errorRate: 0,
      delay: Math.min(LONGEST, 0.5 + lag + (get(live, 'ledger', 'busy') === 'groups' ? 1 : 0) + this.waiting / PAYMENTS + (serverLoad >= 1 ? 30 : 0)),
      unexplained:
        always +
        (this.striking('halfWritten') ? 240 : 0) +
        (this.striking('script') ? 900 : 0) +
        (this.striking('repeat') ? 700 : 0) +
        (this.striking('rounding') ? 14 : 0),
      overdrawn: this.striking('doubleOut') ? 5000 : 0,
      hotLoad: hot,
      serverLoad,
      ledgerLoad: Math.max(ledger, replica),
    };
  }

  protected breaches() {
    const { delay, unexplained, overdrawn } = this.metrics;
    return [
      delay > limits.delay && 'balance',
      unexplained > 0 && 'explained',
      overdrawn > 0 && 'enough',
      // Once, the tax office asks for an old balance.
      this.time > 10 && this.time < 24 && !onlyAdds(this.live) && 'past',
    ].filter((breach) => breach !== false);
  }
  protected feelings(breaches: string[]) {
    return breaches;
  }
}
