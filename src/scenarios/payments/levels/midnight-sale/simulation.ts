import { preparedAnswer } from '../../../../components/attacks';
import { Scaling, SERVER_REQUESTS, startServers } from '../../../../components/server-group';
import { setting } from '../../../../engine/building';
import { has, settingsOf, type Design } from '../../../../engine/design';
import { served, slowdown } from '../../../../engine/flow';
import { IncidentRun, type Incident } from '../../../../engine/incidents';
import type { RunPlan } from '../../../../engine/plan';
import { databaseLoad, EXACT, GIVE_UP_MS } from '../../company';
import {
  canWait,
  FIRST_LIMIT,
  get,
  isFrozen,
  kit,
  limits,
  PEAKS,
  PER_PAYMENT,
  RUSH,
  SECOND_LIMIT,
  sheds,
  shedsExtras,
  usesFirst,
  usesSecond,
  type SaleMetrics,
} from './kit';

const BEFORE = 5000;
const AFTER = 16_000;
const RUSH_WARNING = 20;
const RUSH_SECONDS = 65;
/** What is left when reports, receipts and statistics are gone. */
const ONLY_PAYMENTS = 0.6;
/** What the ledger has to write for each payment, on one of its eight databases. */
const LEDGER_WORK = 0.32;

/** Everything from the levels before, on the one night that everybody will remember. */
export class MidnightRun extends IncidentRun<SaleMetrics> {
  private readonly scaling = new Scaling();

  protected readonly complaintTexts = {
    errors: '“It was in my basket! And then it said no. Now it is sold out!”',
    speed: '“Midnight came, and midnight went, and I am still paying.”',
    once: '“One pair of shoes, two payments. Merry Christmas to you as well.”',
    refunds: '“I sold somebody the wrong size, and I cannot give the money back!”',
  };

  protected readonly incidents: Record<string, Incident> = {
    midnight: {
      on: 'shoppers',
      title: 'It is almost midnight',
      detail: 'In a few seconds, 4,000 people a second will press Pay. That is 32,000 requests per second, six times as many as now.',
      seenBy: ['traffic', 'serverLoad', 'speed', 'errors', 'cardLoad'],
      warning: RUSH_WARNING,
      hurts: () => this.metrics.serverLoad >= 0.95 || this.metrics.ledgerLoad >= 0.95,
      detour: { name: 'Get a larger ledger', seconds: 15, result: 'The ledger is larger. Your servers never get that far.' },
      answers: [{ action: 'extrasOff', name: 'Switch off reports, receipts and statistics until one o’clock', seconds: 8, price: 'and shops have to wait for their numbers' }],
      changes: () => startServers(this.target, this.pending, PEAKS, 'midnight'),
    },
    companyDown: {
      on: 'cards',
      title: 'The first card company does not answer any more',
      detail: () => {
        if (!usesSecond(this.live)) return 'It is the only one that you have. Nobody can pay.';
        return get(this.live, 'app', 'switch') === 'resend'
          ? 'Your servers send all of its open payments to the second one. But the first one had already taken many of them.'
          : 'The second one can take only half of the payments, and you refuse the other half.';
      },
      seenBy: ['errors', 'wrong', 'cardLoad'],
      warning: 6,
      exposed: () => usesFirst(this.live) && !(usesSecond(this.live) && get(this.live, 'app', 'switch') === 'ask' && canWait(this.live)),
      detour: { name: 'Send all open payments to the second company again', seconds: 10, result: 'They have been sent twice now. So have the bills.' },
      answers: [{ action: 'ordersFirst', name: 'Take the orders now, ask about each open payment, and collect the rest later', seconds: 10 }],
      changes: () =>
        usesSecond(this.live) && canWait(this.live) ? setting(this.target, 'app', { switch: 'ask' }, 'Send only new payments to the second company, and ask the first about the open ones') : [],
    },
    hotShop: {
      on: 'ledger',
      title: 'The sneaker shop makes half of all sales',
      detail: 'Two thousand payments a second change the balance of one shop. Each of them waits until the one before it is done, and so does everybody behind them.',
      seenBy: ['ledgerLoad', 'speed'],
      warning: 10,
      exposed: () => get(this.live, 'ledger', 'busy') === 'one',
      detour: { name: 'Get a larger ledger', seconds: 14, result: 'It could do much more now, and it still does one thing at a time with this account.' },
      answers: [{ action: 'bookLater', name: 'Write the lines of this shop on a list, and book them every minute', seconds: 12 }],
      changes: () => setting(this.target, 'ledger', { busy: 'split' }, 'Split busy accounts into 10 parts'),
    },
    robots: {
      on: 'shoppers',
      title: 'Thieves test stolen cards in the crowd',
      detail: 'Tonight, a thousand odd payments a minute are easy to miss. Each one comes from another shop, so none of your limits per shop has noticed. The card companies have.',
      seenBy: ['errors', 'traffic'],
      warning: 14,
      detour: { name: 'Set the limits per shop much lower', seconds: 10, result: 'You have stopped the sneaker shop. The thieves use all the others.' },
      answers: [{ action: 'perCard', name: 'Count how often each card and each address tries, in all shops together', seconds: 8 }],
    },
    release: {
      on: 'app',
      title: 'Somebody released snow at ten to twelve',
      detail: 'Snowflakes that fall over the payment page, made with an AI assistant. For each flake, the page asks your servers where the wind comes from.',
      seenBy: ['traffic', 'serverLoad', 'speed', 'errors'],
      warning: 12,
      exposed: () => !isFrozen(this.live),
      detour: { name: 'Ask for less snow', seconds: 14, result: 'There is less snow. There is hail now.' },
      answers: [preparedAnswer('noSnow', () => has(this.live, 'releases'), ['Go back to the version of this morning', 6], ['Find the new code on every server, and remove it', 36])],
    },
    asking: {
      on: 'app',
      title: 'Every shop asks “is it paid yet?”, every second',
      detail: 'Your messages to the shops are a little late, so their systems have started to ask. Thousands of them, for every single order.',
      seenBy: ['traffic', 'serverLoad', 'speed', 'errors'],
      warning: 13,
      exposed: () => !shedsExtras(this.live),
      detour: { name: 'Send all messages a second time', seconds: 12, result: 'You have twice as much to send, and they still ask.' },
      answers: [{ action: 'askSlower', name: 'Let each shop ask once in 10 seconds, and answer from a list', seconds: 8 }],
    },
    retries: {
      on: 'shoppers',
      title: 'Whoever was refused tries again at once',
      detail: 'A bank said no for a few seconds. Now the pages of all these shoppers try again by themselves, all at the same moment, again and again.',
      seenBy: ['traffic', 'serverLoad', 'speed', 'errors'],
      warning: 13,
      detour: { name: 'Ask people for patience', seconds: 10, result: 'The people are patient. Their pages are not.' },
      answers: [{ action: 'unevenPauses', name: 'Make pages wait longer after each try, and not all equally long', seconds: 8 }],
    },
    queueStops: {
      on: 'queue',
      title: 'Payments disappear while they wait',
      detail: 'The connection to a card company broke for a second. Everything that had just been sent was already gone from the queue, and never arrived.',
      seenBy: ['wrong'],
      warning: 11,
      exposed: () => canWait(this.live) && get(this.live, 'queue', 'remove') === 'taken',
      detour: { name: 'Ask the shoppers to pay again', seconds: 12, result: 'Some of them had paid. Now they have paid twice.' },
      answers: [{ action: 'compareOrders', name: 'Compare orders with payments, and put what is missing back', seconds: 13 }],
      changes: () => setting(this.target, 'queue', { remove: 'finished' }, 'Remove a payment when the card company has answered'),
    },
  };

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  private get isFirstGone() {
    const event = this.event('companyDown');
    return event !== undefined && this.time >= event.at + 4;
  }

  /** Requests per second at this moment. */
  private get arriving() {
    const midnight = this.event('midnight');
    let requests = AFTER;
    if (midnight) {
      const since = this.time - midnight.at - RUSH_WARNING;
      if (since < 0) requests = BEFORE;
      else if (since < RUSH_SECONDS) requests = BEFORE + (RUSH - BEFORE) * Math.min(1, since / 6);
    }
    return requests;
  }
  /** Requests that are not payments, and that come on top. */
  private get noise() {
    let requests = 0;
    if (this.striking('release')) requests += Math.min(60_000, this.strikingFor('release') * 6000);
    if (this.striking('asking')) requests += Math.min(40_000, this.strikingFor('asking') * 6000);
    if (this.striking('retries')) requests += Math.min(45_000, this.strikingFor('retries') * 6000);
    return requests;
  }

  protected advance() {
    this.scaling.step(settingsOf(kit, this.live, 'app'), this.metrics.serverLoad, this.time);
  }

  protected measure(): SaleMetrics {
    const { live } = this;
    const requests = this.arriving + this.noise;
    const servers = this.scaling.servers(settingsOf(kit, live, 'app'));
    const full = servers * SERVER_REQUESTS;
    const isPlain = this.solved('midnight') || (shedsExtras(live) && requests > 0.8 * full);
    const serverLoad = (requests * (isPlain ? ONLY_PAYMENTS : 1)) / full;

    const payments = this.arriving / PER_PAYMENT;
    const isHot = this.striking('hotShop');
    const ledgerLoad = isHot ? 1 : databaseLoad(kit, live, 'ledger', { writes: payments * LEDGER_WORK, reads: 60 });
    const room = (usesFirst(live) && !this.isFirstGone ? FIRST_LIMIT : 0) + (usesSecond(live) ? SECOND_LIMIT : 0);
    const waits = canWait(live) || this.solved('companyDown');
    const accepted = waits ? 1 : Math.min(1, room / payments);
    const resends = this.striking('companyDown') && usesSecond(live) && get(live, 'app', 'switch') === 'resend';

    return {
      requests,
      speedMs: Math.min(GIVE_UP_MS, 1200 + 40 * slowdown(serverLoad) + (isHot ? 5000 : 40 * slowdown(ledgerLoad))),
      errorRate: 1 - served(serverLoad) * served(ledgerLoad) * accepted * (this.striking('robots') ? 0.95 : 1),
      wrong: (resends ? 3000 : 0) + (this.striking('queueStops') ? 250 : 0) + (EXACT.includes(get(live, 'ledger', 'type')) ? 0 : 40),
      // Refunds are refused by chance as well, unless somebody has said that they matter.
      shopsWork: serverLoad < 0.95 && ledgerLoad < 0.95 && !(sheds(live) && !shedsExtras(live) && requests > 0.8 * full),
      cardLoad: room > 0 ? payments / room : 1,
      serverLoad,
      ledgerLoad,
    };
  }

  protected breaches() {
    const { errorRate, speedMs, wrong, shopsWork } = this.metrics;
    return [
      errorRate > limits.errorRate && 'errors',
      speedMs > limits.speedMs && 'speed',
      wrong > 0 && 'once',
      !shopsWork && 'refunds',
    ].filter((breach) => breach !== false);
  }
  protected feelings(breaches: string[]) {
    return breaches;
  }
}
