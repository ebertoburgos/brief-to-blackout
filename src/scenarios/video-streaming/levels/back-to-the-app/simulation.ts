import { databaseSizes, databaseTypes, type DatabaseType } from '../../../../components/database';
import type { Size } from '../../../../components/server';
import { connected, type Design } from '../../../../engine/design';
import { slowdown } from '../../../../engine/flow';
import { IncidentRun, type Incident } from '../../../../engine/incidents';
import type { RunPlan } from '../../../../engine/plan';
import { TICKS_PER_SECOND } from '../../../../engine/run';
import { TIMEOUT_MS } from '../../../../engine/signal';
import { setting } from '../../site';
import { deadlines, get, kit, limits, PAGE_REQUESTS, PARTNER_LIMIT, pays, publishes, readsFrom, RESULTS, type DeliveryMetrics } from './kit';

const FIRST_STEP = 3;
/** Seconds of the run that copying all results takes, and what it asks from a database meanwhile. */
const COPY = { all: { seconds: 20, writes: 2500 }, steady: { seconds: 66, writes: 400 } };
const REAL_SECONDS = 30;
/** A company that is called too often answers only this share of the calls. */
const REFUSED = 0.15;
/** How long the payment company is away: twenty minutes. */
const AWAY = 40;

/** Results are only worth something once they are where people need them. */
export class DeliveryRun extends IncidentRun<DeliveryMetrics> {
  private published = 0;
  private paid = 0;
  private doubled = 0;

  protected readonly complaintTexts = {
    speed: '“The page with my earnings does not load.”',
    errors: '“I get an error where my earnings should be.”',
    fresh: '“It still shows what I earned yesterday.”',
    paid: '“My payment is wrong, or it did not come at all.”',
    mix: '“My total is from today, but the videos below it are from yesterday. It does not add up!”',
  };

  protected readonly incidents: Record<string, Incident> = {
    refused: {
      on: 'partner',
      title: 'The payment company refuses your calls',
      detail: '“Too many requests.” You send thousands of calls each second, and it accepts 500. It now refuses nearly all of them.',
      seenBy: ['paid', 'doubled'],
      exposed: () => pays(this.live) && get(this.live, 'partner', 'pace') === 'fast' && this.paid < 1,
      detour: { name: 'Use ten machines to send the calls', seconds: 12, result: 'The payment company counts all of them together, and refuses even more.' },
      answers: [],
      changes: () => setting(this.target, 'partner', { pace: 'limit' }, 'Send just under 500 calls per second'),
    },
    noAnswer: {
      on: 'partner',
      title: 'A few thousand calls got no answer',
      detail: 'Were these creators paid, and only the answer got lost? Or did the call never arrive? Your connector tries them all again.',
      seenBy: ['paid', 'doubled'],
      warning: 10,
      exposed: () => pays(this.live) && get(this.live, 'partner', 'id') === 'none',
      detour: { name: 'Send all of them once more, to be sure', seconds: 12, result: 'Now even more creators have been paid twice.' },
      answers: [{ action: 'askList', name: 'Stop, and compare with their list of payments', seconds: 12 }],
      changes: () => setting(this.target, 'partner', { id: 'order' }, 'Send a payment number, so that they can notice repeats'),
    },
    nonsense: {
      on: 'publisher',
      title: 'Creators seem to earn a hundred times too much',
      detail: () =>
        `An AI assistant rewrote a step of the report, and nobody checked it. It now gives cents where there used to be dollars.${
          this.comparing ? ' Your publishing job noticed, and stopped.' : ''
        }`,
      seenBy: ['published', 'paid', 'speed'],
      warning: () => (this.comparing ? 15 : 0),
      detour: { name: 'Run the same job again', seconds: 14, result: 'It makes the same mistake, only fresher.' },
      answers: [this.goBack()],
    },
    corrected: {
      on: 'publisher',
      title: 'Corrected results have to be copied again',
      detail: 'Finance corrected a mistake. All 2 million results are copied once more, now that everybody is awake and looking.',
      seenBy: ['speed', 'resultsLoad', 'published'],
      warning: 10,
      exposed: () => publishes(this.live) && readsFrom(this.live) === 'results' && get(this.live, 'publisher', 'pace') === 'all',
      detour: { name: 'Copy faster, so that it is over sooner', seconds: 10, result: 'The database has no room left for pages at all.' },
      answers: [],
      changes: () => setting(this.target, 'publisher', { pace: 'steady' }, 'Write in small groups, with a pause between them', 'and it takes longer'),
    },
    halfway: {
      on: 'publisher',
      title: 'Copying stopped halfway',
      detail: 'Half of the pages have results of today, and the other half of yesterday. The totals on top belong to neither.',
      seenBy: ['published'],
      exposed: () => publishes(this.live) && get(this.live, 'publisher', 'change') === 'place',
      detour: { name: 'Start copying from the beginning', seconds: 12, result: 'Pages still mix two days until it is done, and it stops again.' },
      answers: [{ action: 'copyRest', name: 'Find out where it stopped, and copy the rest', seconds: 12 }],
      changes: () => setting(this.target, 'publisher', { change: 'switch' }, 'Copy next to the old results, and switch at the end'),
    },
    partnerDown: {
      on: 'bank',
      title: 'The payment company does not answer at all',
      detail: 'Their status page says that they are working on it. Your connector keeps calling, thousands of times.',
      seenBy: ['paid'],
      exposed: () => pays(this.live) && this.paid < 1 && get(this.live, 'partner', 'retry') === 'again',
      hurts: () => this.strikingFor('partnerDown') > AWAY / 4,
      detour: { name: 'Call them more often, to notice when they are back', seconds: 12, result: 'They have blocked you now.' },
      answers: [],
      changes: () => setting(this.target, 'partner', { retry: 'wait' }, 'Wait longer after each try, and go on where you stopped'),
    },
  };

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  private get comparing() {
    return publishes(this.live) && get(this.live, 'publisher', 'test') === 'compare';
  }
  /** With the old results still there, going back is a switch. Otherwise everything is copied again. */
  private goBack() {
    const run = this;
    const canSwitch = () => publishes(run.live) && get(run.live, 'publisher', 'change') === 'switch';
    return {
      action: 'goBack',
      get name() {
        return canSwitch() ? 'Switch back, correct the step, and publish again' : 'Correct the step, and copy everything again';
      },
      get seconds() {
        return canSwitch() ? 6 : 30;
      },
    };
  }

  private get copying() {
    return publishes(this.live) && this.time >= FIRST_STEP && this.published < 1;
  }
  private get partnerAway() {
    const event = this.active('partnerDown');
    if (!event) return false;
    // Whoever keeps calling is blocked, even after the other company is back.
    return this.time < event.at + AWAY || this.striking('partnerDown');
  }

  /** Calls above the limit fail, and somebody has to find out which ones. */
  private get refusing() {
    return pays(this.live) && get(this.live, 'partner', 'pace') === 'fast' && this.time > 10 && this.paid < 1;
  }

  protected advance() {
    const { live, time } = this;
    if (this.copying) this.published = Math.min(1, this.published + 1 / (COPY[get<'all' | 'steady'>(live, 'publisher', 'pace')].seconds * TICKS_PER_SECOND));
    if (pays(live) && time >= FIRST_STEP && !this.partnerAway) {
      const calls = PARTNER_LIMIT * (get(live, 'partner', 'pace') === 'fast' ? REFUSED : 1);
      this.paid = Math.min(1, this.paid + (calls * REAL_SECONDS) / RESULTS / TICKS_PER_SECOND);
    }
    if (this.striking('noAnswer')) this.doubled = 0.002;
    else if (this.solved('noAnswer') || get(live, 'partner', 'id') === 'order') this.doubled = 0;
  }

  protected measure(): DeliveryMetrics {
    const { live } = this;
    const place = readsFrom(live);
    const loadOf = (type: DatabaseType, size: Size, reads: number, writes: number) =>
      (reads * databaseTypes[type].readCost + writes * databaseTypes[type].writeCost) / databaseSizes.operationsPerSecond[size];
    const again = this.striking('corrected') ? COPY.all.writes : 0;
    const writes = this.copying ? COPY[get<'all' | 'steady'>(live, 'publisher', 'pace')].writes : again;
    const type = get<DatabaseType | null>(live, 'results', 'type') ?? 'keyValue';
    const resultsLoad = connected(live, 'publisher', 'results') || place === 'results' ? loadOf(type, get<Size>(live, 'results', 'size'), place === 'results' ? PAGE_REQUESTS : 0, writes) : 0;
    const reportLoad = 0.2 + (place === 'warehouse' ? loadOf('columnar', 'L', PAGE_REQUESTS, 0) : 0);

    const busy = place === 'results' ? resultsLoad : place === 'warehouse' ? reportLoad : 0.3;
    const base = place === 'files' ? (connected(live, 'viewers', 'cdn') ? 40 : 110) : place === 'results' ? 35 : 700;
    return {
      requests: PAGE_REQUESTS,
      speedMs: busy >= 1 || !place ? TIMEOUT_MS : Math.min(TIMEOUT_MS, base * slowdown(busy)),
      errorRate: busy > 1 ? 1 - 1 / busy : 0,
      published: place === 'warehouse' ? 1 : this.published,
      paid: this.paid,
      doubled: this.doubled,
      resultsLoad,
      reportLoad,
    };
  }

  protected breaches() {
    const { speedMs, errorRate, published } = this.metrics;
    const inPlace = publishes(this.live) && get(this.live, 'publisher', 'change') === 'place';
    // Results that were held back are only late. Results that nobody looked at are on every page.
    const nonsense = this.striking('nonsense') && this.strikingFor('nonsense') > (this.comparing ? 4 : 0);
    return [
      (speedMs > limits.speedMs || errorRate > limits.errorRate) && 'speed',
      ((this.time > deadlines.published && published < 1) || nonsense) && 'fresh',
      ((this.time > deadlines.paid && this.paid < 1) || this.doubled > 0 || this.refusing || (this.time > 40 && this.time < 60 && !pays(this.live))) && 'paid',
      inPlace && ((this.published > 0 && this.published < 1) || this.striking('halfway')) && 'mix',
    ].filter((breach) => breach !== false);
  }
  protected feelings(breaches: string[]) {
    return breaches;
  }
}
