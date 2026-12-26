import { preparedAnswer } from '../../../../components/attacks';
import { setting } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { served, slowdown } from '../../../../engine/flow';
import { IncidentRun, type Incident } from '../../../../engine/incidents';
import type { RunPlan } from '../../../../engine/plan';
import { databaseLoad, GIVE_UP_MS, HOLDS } from '../../company';
import { blocksRobots, get, hasPipeline, hasVault, kit, limits, limitsShops, numbersStayOut, PAYMENTS, passes, releasesSafely, type SecretMetrics } from './kit';

const APPROVAL_MS = 2000;
/** Numbers that one machine of the vault can swap each second. */
const VAULT_MACHINE = 200;

/** A card number is only dangerous where it is. So the fewer places, the better. */
export class SecretRun extends IncidentRun<SecretMetrics> {
  protected readonly complaintTexts = {
    speed: '“One click, they said. One click, and then a minute.”',
    errors: '“My card works everywhere, and not here?”',
    places: '“The auditor would like to see your logs. All of them.”',
    chain: '“I saved my card in your shop in Rome. Why not here?”',
  };

  protected readonly incidents: Record<string, Incident> = {
    bots: {
      on: 'shoppers',
      title: 'Robots try 50,000 stolen cards',
      detail: 'Each one pays $1 in a small shop, to see which cards still work. The card company has noticed all these bad cards, and begins to refuse good ones from you as well.',
      seenBy: ['errors', 'openLoad'],
      warning: 14,
      exposed: () => !limitsShops(this.live) && !blocksRobots(this.live),
      detour: { name: 'Add servers', seconds: 12, result: 'Now the robots can try their cards faster.' },
      stopgap: { name: 'Block their addresses', seconds: 3, holds: 22, result: 'They are gone, and already on their way back from other addresses.' },
      answers: [{ action: 'askBank', name: 'Ask for a code from the bank’s app when a new card pays $1', seconds: 12 }],
      changes: () => [
        ...(passes(this.live, 'gateway') ? setting(this.target, 'gateway', { perUser: 'limited' }, 'Limit how many payments one shop can send') : []),
        ...(passes(this.live, 'firewall') ? setting(this.target, 'firewall', { mode: 'block' }, 'Give visitors who behave like robots a puzzle') : []),
      ],
    },
    newForm: {
      on: 'app',
      title: 'Card numbers appear in your logs',
      detail: () =>
        `An AI assistant wrote a new payment form. ${
          numbersStayOut(this.live) ? 'It sends the card to your servers again, instead of the vault, and' : 'To find mistakes more easily,'
        } it writes every request into the log, with the number in it. 40 colleagues can read that log.`,
      seenBy: ['places'],
      warning: () => (releasesSafely(this.live) ? 16 : 13),
      detour: { name: 'Remind everybody that the log is secret', seconds: 10, result: 'They agree. The numbers are still there, and more arrive every second.' },
      answers: [
        preparedAnswer('oldForm', () => hasPipeline(this.live), ['Go back to the form of yesterday, and erase the log', 7], ['Find the new form on each server, replace it, and erase the log', 30]),
      ],
    },
    stolenKey: {
      on: 'app',
      title: 'Somebody uses the key of a shop',
      detail: 'A shop put its secret key into its web page, where anybody can read it. A thief now sends payments and refunds in its name, and the card company refuses more and more.',
      seenBy: ['errors'],
      warning: 13,
      detour: { name: 'Close the shop until Monday', seconds: 10, result: 'It lost a day of sales, opened again, and still has the same key.' },
      answers: [{ action: 'newKey', name: 'Give the shop a second key, move it over, and then end the first one', seconds: 9 }],
    },
    securityCode: {
      on: 'cardVault',
      title: 'The auditor finds security codes',
      detail: 'The three digits on the back prove that somebody holds the card. After the payment nobody may keep them, not even encrypted. You have two million of them.',
      seenBy: ['places'],
      warning: 14,
      exposed: () => !hasVault(this.live) || get(this.live, 'cardVault', 'keep') === 'both',
      detour: { name: 'Encrypt the codes', seconds: 12, result: 'The rule has no exception for that. The auditor is still waiting.' },
      answers: [{ action: 'eraseCodes', name: 'Erase all codes, and the field that saves them', seconds: 11 }],
      changes: () => (hasVault(this.live) ? setting(this.target, 'cardVault', { keep: 'number' }, 'Keep the number only') : []),
    },
    vaultBusy: {
      on: 'cardVault',
      title: 'Every payment waits for the vault',
      detail: 'A large shop has moved to you, and brings all of its saved cards at once. The vault can hardly answer anybody else.',
      seenBy: ['vaultLoad', 'speed', 'errors'],
      warning: 10,
      exposed: () => hasVault(this.live),
      hurts: () => this.metrics.vaultLoad >= 0.95,
      answers: [{ action: 'moveAtNight', name: 'Bring over the saved cards at night, a few at a time', seconds: 9 }],
      changes: () => setting(this.target, 'cardVault', { machines: 'two' }, 'Run the vault on two machines', '$1.20 more per hour'),
    },
    price: {
      on: 'app',
      title: 'Somebody bought a $900 bicycle for 90 cents',
      detail: 'The page of the shop sends the amount, and a shopper can change what their own page sends. The trick is on a forum now, and shops cancel one order after the other.',
      seenBy: ['errors'],
      warning: 14,
      exposed: () => get(this.live, 'app', 'price') === 'page',
      detour: { name: 'Hide the amount on the page', seconds: 10, result: 'It is hidden from people who would not have changed it.' },
      answers: [{ action: 'compareOrder', name: 'Compare each amount with the shop before you charge it', seconds: 10 }],
      changes: () => setting(this.target, 'app', { price: 'order' }, 'Take the amount from the order that the shop has signed'),
    },
  };

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  protected advance() {}

  protected measure(): SecretMetrics {
    const { live } = this;
    const busy = Math.min(0.92, 0.5 + this.time / 60);
    const robots = this.striking('bots') ? 25 : 0;
    const arriving = PAYMENTS * busy + robots;
    const moving = this.striking('vaultBusy') ? 170 : 0;
    const vaultLoad = hasVault(live) ? (arriving + moving) / (VAULT_MACHINE * (get(live, 'cardVault', 'machines') === 'two' ? 2 : 1)) : 0;
    const openLoad = (arriving * APPROVAL_MS) / 1000 / (get<number>(live, 'app', 'count') * HOLDS);
    const full = databaseLoad(kit, live, 'database', { reads: 2.5 * arriving, writes: arriving, searches: 10 * busy });

    // The vault, the servers, and the database next to them.
    let places = numbersStayOut(live) ? 1 : hasVault(live) ? 2 : 3;
    if (this.striking('newForm')) places += 2;
    if (this.striking('securityCode')) places += 1;

    const refused = (this.striking('bots') ? 0.06 : 0) + (this.striking('stolenKey') ? 0.05 : 0) + (this.striking('price') ? 0.03 : 0);
    return {
      requests: arriving,
      speedMs: Math.min(GIVE_UP_MS, APPROVAL_MS + 40 * slowdown(openLoad) + 60 * slowdown(full) + (hasVault(live) ? 50 * slowdown(vaultLoad) : 0)),
      errorRate: 1 - served(openLoad) * served(full) * served(vaultLoad) * (1 - refused),
      places,
      openLoad,
      vaultLoad,
      databaseLoad: full,
    };
  }

  protected breaches() {
    const { speedMs, errorRate, places } = this.metrics;
    return [
      speedMs > limits.speedMs && 'speed',
      errorRate > limits.errorRate && 'errors',
      places > limits.places && 'places',
      // Once, a shopper with a saved card walks into another shop of the chain.
      this.time > 12 && this.time < 25 && hasVault(this.live) && get(this.live, 'cardVault', 'token') === 'shop' && 'chain',
    ].filter((breach) => breach !== false);
  }
  protected feelings(breaches: string[]) {
    return breaches;
  }
}
