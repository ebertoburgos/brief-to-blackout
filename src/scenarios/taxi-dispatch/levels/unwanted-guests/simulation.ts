import { flood, injectedCommand, insider, leakedKey, ransom, scraper, stolenPasswords } from '../../../../components/attacks';
import { databaseSizes, databaseTypes, type DatabaseType } from '../../../../components/database';
import { SERVER_REQUESTS } from '../../../../components/server-group';
import type { Size } from '../../../../components/server';
import { setting } from '../../../../engine/building';
import { has, type Design } from '../../../../engine/design';
import { served, slowdown } from '../../../../engine/flow';
import { IncidentRun, type Incident } from '../../../../engine/incidents';
import type { RunPlan } from '../../../../engine/plan';
import { TIMEOUT_MS } from '../../../../engine/signal';
import { absorbs, asksTwice, blocks, canProve, get, hasBackups, keepsPrivate, kit, limits, limitsTries, limitsUsers, type GuestMetrics } from './kit';

const REQUESTS = 6000;
const FLOOD_REQUESTS = 60_000;
/** Robots try passwords every day, attack or not. */
const EVERY_DAY = { from: 12, to: 22 };

/** The traffic is the same as always. The visitors are not. */
export class GuestRun extends IncidentRun<GuestMetrics> {
  protected readonly complaintTexts = {
    errors: '“I cannot order a taxi. Is this the attack from the news?”',
    accounts: '“I drove all week, and my pay went to a bank account that is not mine.”',
    private: '“Somebody I do not know told me where I was on Saturday night.”',
    prove: '“You cannot even tell me who has looked at my trips?”',
    queue: '“I have waited two hours at the airport. The three taxis in front of me do not exist.”',
  };

  protected readonly incidents: Record<string, Incident> = {
    passwords: stolenPasswords({
      on: 'drivers',
      title: 'Strangers sign in as your drivers',
      detail: 'They use passwords that were stolen from another company. Once they are in, they change the bank account, and tonight’s pay goes to them.',
      seenBy: ['stolen'],
      exposed: () => !asksTwice(this.live),
      warning: 14,
      detour: { name: 'Ask drivers to choose better passwords', seconds: 12, result: 'A few did. The stolen ones still work for all the others.' },
      answers: [{ action: 'secondProof', name: 'Freeze changes of bank accounts, and ask each driver for a code', seconds: 9, price: 'drivers have to sign in again' }],
    }),
    leakedKey: leakedKey({
      on: 'database',
      detail: 'An AI assistant wrote an example for the website, and put the real key in it. Somebody has found it, and is reading trips.',
      seenBy: ['leaked', 'databaseLoad'],
      hasVault: () => has(this.live, 'vault'),
      warning: 13,
    }),
    fakeTaxis: {
      on: 'app',
      title: 'Two hundred taxis at the airport do not exist',
      detail: 'A small program sends false positions. Its owner is always first in line, and real drivers wait behind taxis that nobody can see.',
      seenBy: ['fake'],
      warning: 10,
      exposed: () => get(this.live, 'app', 'trust') === 'believe',
      detour: { name: 'Give the airport a longer line', seconds: 12, result: 'It filled up with taxis that do not exist.' },
      stopgap: { name: 'Close these 200 accounts', seconds: 3, holds: 25, result: 'The line is real again, for now. New accounts are being made.' },
      answers: [{ action: 'checkPhones', name: 'Ask every taxi in the line for a photo of where it stands', seconds: 14 }],
      changes: () => setting(this.target, 'app', { trust: 'check' }, 'Refuse positions that no car could reach'),
    },
    insider: insider({
      on: 'database',
      title: 'A staff account looks up where people live',
      detail: 'It opens the trips of the same few people every night. Its owner left the company in spring, and nobody closed the account.',
      seenBy: ['leaked'],
      hasLog: () => has(this.live, 'accessLog'),
      warning: 13,
    }),
    copycat: scraper({
      on: 'app',
      title: 'A competitor copies your map',
      detail: 'One account asks for the taxis on every corner of every city, a thousand times a minute. Soon, they know where all your drivers are.',
      seenBy: ['leaked', 'serverLoad'],
      exposed: () => !limitsUsers(this.live),
      answers: [{ action: 'slowPages', name: 'Show less to anybody who asks too often', seconds: 7 }],
      warning: 14,
    }),
    injected: injectedCommand({
      on: 'database',
      title: 'The search for lost things runs commands on your database',
      seenBy: ['leaked', 'databaseLoad'],
      exposed: () => !blocks(this.live),
      warning: 16,
    }),
    flood: flood({
      on: 'app',
      detail: 'Hundreds of thousands of hacked cameras and routers all ask for a taxi. A letter asks for money to make it stop.',
      seenBy: ['errors', 'serverLoad'],
      exposed: () => !absorbs(this.live),
    }),
    ransom: ransom({
      on: 'database',
      seenBy: ['errors', 'databaseLoad'],
      hasBackups: () => hasBackups(this.live),
      warning: 10,
      detail: 'Somebody got in weeks ago, and waited. In a few seconds, all trips and accounts will be scrambled, and there is a letter that asks for money.',
    }),
  };

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  private get everyDay() {
    return this.time > EVERY_DAY.from && this.time < EVERY_DAY.to;
  }

  protected advance() {}

  protected measure(): GuestMetrics {
    const { live } = this;
    const busyness = Math.min(1, 0.6 + this.time / 60);
    let requests = REQUESTS * busyness;
    if (this.striking('flood')) requests += FLOOD_REQUESTS;
    if (this.striking('copycat')) requests += 1500;
    const serverLoad = requests / (get<number>(live, 'app', 'count') * SERVER_REQUESTS);

    const type = databaseTypes[get<DatabaseType | null>(live, 'database', 'type') ?? 'relational'];
    const reading = (this.striking('leakedKey') ? 250 : 0) + (this.striking('injected') ? 250 : 0);
    const databaseLoad =
      (busyness * (400 * type.readCost + 200 * type.writeCost + 8 * type.searchCost) + reading) / databaseSizes.operationsPerSecond[get<Size>(live, 'database', 'size')];

    let stolen = this.striking('passwords') ? 60 : 0;
    if (this.everyDay && !limitsTries(live) && !asksTwice(live)) stolen += 3;
    let leaked = 0;
    if (this.striking('leakedKey')) leaked += 9000;
    if (this.striking('injected')) leaked += 5000;
    if (this.striking('copycat')) leaked += 1000;
    if (this.striking('insider')) leaked += 12;
    if (this.everyDay && !keepsPrivate(live)) leaked += 5;
    const locked = this.striking('ransom') ? 0.6 : 0;
    const fake = this.striking('fakeTaxis') ? 0.04 : 0;

    return {
      requests,
      speedMs: Math.min(TIMEOUT_MS, 90 * slowdown(serverLoad) + 60 * slowdown(databaseLoad)),
      errorRate: 1 - (1 - locked) * (1 - fake) * served(serverLoad) * served(databaseLoad),
      stolen,
      leaked,
      fake,
      serverLoad,
      databaseLoad,
    };
  }

  protected breaches() {
    const { errorRate, stolen, leaked } = this.metrics;
    return [
      errorRate > limits.errorRate && 'errors',
      stolen > 0 && 'accounts',
      leaked > 0 && 'private',
      // Somebody asks who has opened their trips. By law, you have to answer.
      this.everyDay && !canProve(this.live) && 'prove',
    ].filter((breach) => breach !== false);
  }
  protected feelings(breaches: string[]) {
    return breaches.map((breach) => (breach === 'errors' && this.striking('fakeTaxis') ? 'queue' : breach));
  }
}
