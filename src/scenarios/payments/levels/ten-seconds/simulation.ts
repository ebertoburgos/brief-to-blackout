import { preparedAnswer } from '../../../../components/attacks';
import { SERVER_REQUESTS } from '../../../../components/server-group';
import { setting } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { served, slowdown } from '../../../../engine/flow';
import { IncidentRun, type Incident } from '../../../../engine/incidents';
import type { RunPlan } from '../../../../engine/plan';
import { databaseLoad } from '../../company';
import { get, homeOf, isExact, kit, limits, REGIONS, REQUESTS, screens, TRANSFERS, usesRouter, type TransferMetrics } from './kit';

/** Seconds that each step of a transfer takes. */
const OTHER_BANK = 3;
const COMPARE_EACH = 7;
const AGREEMENT = 0.6;
const NAME_CHECK = 0.4;
const ACROSS_THE_WORLD = 0.8;
/** Reaching an agreement costs the ledger some work as well. */
const AGREEMENT_WORK = 1.2;

/** One balance, three regions, and nobody who sleeps at the same time. */
export class TransferRun extends IncidentRun<TransferMetrics> {
  protected readonly complaintTexts = {
    ten: '“I am at the till, and it is still ‘sending’. People are looking at me.”',
    once: '“My daughter and I both sent our last $300. And both of them arrived?”',
    name: '“I sent my rent to a stranger. Nobody told me that it was not my landlord!”',
    up: '“It is noon here, and you are doing maintenance?”',
  };

  protected readonly incidents: Record<string, Incident> = {
    twoPlaces: {
      on: 'ledger',
      title: 'The same money leaves from two regions',
      detail: 'A group of thieves shares accounts between Lisbon and São Paulo. They send everything they have at the same second, from both sides. Each region sees enough money, and hears about the other one too late.',
      seenBy: ['twice'],
      warning: 13,
      exposed: () => homeOf(this.live) === 'any',
      detour: { name: 'Copy the balances between the regions more often', seconds: 12, result: 'Light needs time to cross an ocean. The thieves need less.' },
      answers: [{ action: 'askHome', name: 'Let one region decide about each account, and the others ask it', seconds: 14 }],
      changes: () => setting(this.target, 'ledger', { home: 'home' }, 'Give each person a home region, which decides alone'),
    },
    tableChange: {
      on: 'ledger',
      title: 'Nobody can send money. The ledger is locked',
      detail: 'A new column for the reason of a transfer. An AI assistant wrote one command that changes all four billion lines, and nobody may touch the table until it is done.',
      seenBy: ['errors', 'ledgerLoad', 'seconds'],
      warning: 15,
      detour: { name: 'Wait until it is done', seconds: 14, result: 'It has done 3%. You have used the time of a whole month.' },
      answers: [{ action: 'smallSteps', name: 'Stop it, add an empty column, and fill it in small steps', seconds: 8 }],
    },
    regionCut: {
      on: 'app',
      title: 'South America is cut off',
      detail: () =>
        homeOf(this.live) === 'home'
          ? 'A ship has pulled up a cable. Nobody can reach the accounts that have their home there, and you do not know if that region is still working.'
          : 'A ship has pulled up a cable. Whatever is there cannot be reached from anywhere else.',
      seenBy: ['errors', 'seconds', 'serverLoad'],
      warning: () => (homeOf(this.live) === 'home' ? 16 : 10),
      exposed: () => !usesRouter(this.live) || homeOf(this.live) === 'home' || homeOf(this.live) === 'one' || this.metrics.serverLoad > 0.95,
      detour: { name: 'Send divers', seconds: 12, result: 'They have found the cable, and a very old anchor. It takes a week.' },
      answers: [
        preparedAnswer(
          'moveHomes',
          () => homeOf(this.live) !== 'one' && usesRouter(this.live),
          ['Make sure that region has stopped, and move its accounts to their copy', 8],
          ['Build everything again in another region, from the copy of last night', 36],
        ),
      ],
    },
    noAnswer: {
      on: 'bankLink',
      title: 'A large bank does not answer',
      detail: 'You wait 10 seconds, take it as a no, and give the money back. But some of these transfers did arrive. Now the money is there, and here.',
      seenBy: ['twice'],
      warning: 11,
      exposed: () => get(this.live, 'bankLink', 'unknown') === 'assume',
      detour: { name: 'Wait for a minute instead of 10 seconds', seconds: 10, result: 'People wait at the till for a minute now, and still nobody knows.' },
      answers: [{ action: 'askBank', name: 'Ask that bank for a list of what it has received, and correct your ledger', seconds: 13 }],
      changes: () => setting(this.target, 'bankLink', { unknown: 'hold' }, 'Say “not yet”, hold the money, and ask what became of it'),
    },
    newList: {
      on: 'screening',
      title: 'A new list of forbidden names has arrived',
      detail: 'It has 2,000 new names, in four alphabets. Each transfer is compared with all of them while two people wait, and it takes twice as long as yesterday.',
      seenBy: ['seconds'],
      warning: 10,
      exposed: () => screens(this.live) && get(this.live, 'screening', 'when') === 'each',
      detour: { name: 'Leave out the names in other alphabets', seconds: 10, result: 'That is most of the list. The authorities would like to talk to you.' },
      answers: [{ action: 'checkTonight', name: 'Compare all customers once, now, and remember the result', seconds: 12 }],
      changes: () => setting(this.target, 'screening', { when: 'daily' }, 'Check all customers at each new list, and not each transfer'),
    },
    wrongName: {
      on: 'people',
      title: 'Hundreds of people send money to “their bank”',
      detail: 'A friendly voice on the phone says that their account is in danger, and that they should move their money to a safe one. It belongs to the voice.',
      seenBy: ['twice'],
      warning: 13,
      detour: { name: 'Give all of them their money back', seconds: 10, result: 'You have paid once. The voice is still on the phone.' },
      answers: [{ action: 'warnFirst', name: 'Hold large transfers to new accounts for an hour, and say why', seconds: 9 }],
    },
    oldRate: {
      on: 'app',
      title: 'Somebody earns $2,000 a minute with your exchange rate',
      detail: 'The connection to the currency market stopped an hour ago, and you still use the last rate. One person has noticed. They change dollars into reais and back, again and again.',
      seenBy: ['twice'],
      warning: 13,
      detour: { name: 'Close the account of that person', seconds: 10, result: 'They have told their friends.' },
      answers: [{ action: 'shortRates', name: 'Let each rate end after 30 seconds, and stop exchanging without a new one', seconds: 8 }],
    },
  };

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  private get isCut() {
    const cut = this.event('regionCut');
    return cut !== undefined && this.time >= cut.at;
  }

  protected advance() {}

  protected measure(): TransferMetrics {
    const { live } = this;
    const busy = Math.min(1, 0.6 + this.time / 75);
    const home = homeOf(live);
    // Once a region is gone, the others have to do its work.
    const regions = this.isCut ? REGIONS - 1 : REGIONS;
    const nearby = usesRouter(live) ? regions / REGIONS : 1 / REGIONS;
    const serverLoad = (REQUESTS * busy) / (get<number>(live, 'app', 'count') * SERVER_REQUESTS * nearby);
    const full = databaseLoad(kit, live, 'ledger', { writes: TRANSFERS * 2 * busy, reads: 300 * busy }) * (home === 'majority' ? AGREEMENT_WORK : 1);

    const locked = this.striking('tableChange') ? 1 : 0;
    const away = this.striking('regionCut') ? (home === 'one' || !usesRouter(live) ? 1 : 1 / REGIONS) : 0;
    const compares = screens(live) && get(live, 'screening', 'when') === 'each' ? COMPARE_EACH * (this.striking('newList') ? 2 : 1) : 0;
    const seconds =
      OTHER_BANK +
      compares +
      (home === 'majority' ? AGREEMENT : 0) +
      (home === 'one' || !usesRouter(live) ? ACROSS_THE_WORLD : 0) +
      (get(live, 'app', 'name') === 'check' ? NAME_CHECK : 0) +
      0.1 * slowdown(serverLoad) +
      0.1 * slowdown(full);
    return {
      requests: REQUESTS * busy,
      speedMs: Math.min(60, seconds) * 1000,
      errorRate: 1 - served(serverLoad) * served(full) * (1 - Math.max(locked, away)),
      seconds: Math.min(60, seconds),
      twice:
        (isExact(live) ? 0 : 400) +
        (this.striking('twoPlaces') ? 18_000 : 0) +
        (this.striking('noAnswer') ? 9000 : 0) +
        (this.striking('wrongName') ? 25_000 : 0) +
        (this.striking('oldRate') ? 2000 : 0),
      serverLoad,
      ledgerLoad: locked ? 1 : full,
    };
  }

  protected breaches() {
    const { seconds, errorRate, twice } = this.metrics;
    // Once, somebody mistypes the number of their landlord.
    const mistyped = this.time > 10 && this.time < 22 && get(this.live, 'app', 'name') === 'none';
    return [
      seconds > limits.seconds && 'ten',
      twice > 0 && 'once',
      mistyped && 'name',
      errorRate > limits.errorRate && 'up',
    ].filter((breach) => breach !== false);
  }
  protected feelings(breaches: string[]) {
    return breaches;
  }
}
