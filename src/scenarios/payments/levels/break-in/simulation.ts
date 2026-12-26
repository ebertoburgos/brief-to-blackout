import { preparedAnswer, ransom, stolenPasswords } from '../../../../components/attacks';
import { SERVER_REQUESTS } from '../../../../components/server-group';
import { setting } from '../../../../engine/building';
import { has, type Design } from '../../../../engine/design';
import { served, slowdown } from '../../../../engine/flow';
import { IncidentRun, type Incident } from '../../../../engine/incidents';
import type { RunPlan } from '../../../../engine/plan';
import { databaseLoad, GIVE_UP_MS } from '../../company';
import {
  blocks,
  canRestore,
  cannotBeFooled,
  changesKeys,
  get,
  hasLog,
  hasVault,
  keepsLog,
  kit,
  limits,
  limitsRefunds,
  REQUESTS,
  smallRights,
  usesSignIn,
  type BreakInMetrics,
} from './kit';

/** Two refunds of $90 every second. */
const REFUNDS = 10_800;
/** What one person may send back without asking anybody, as a share of that. */
const LIMITED = 0.1;

/** One attacker, who goes further for as long as nobody stops them. Nothing breaks, so nothing turns red by itself. */
export class BreakInRun extends IncidentRun<BreakInMetrics> {
  protected readonly complaintTexts = {
    money: '“You sent $4,000 back to somebody who never bought anything from us.”',
    errors: '“Our till says ‘try again’. There is a line to the door!”',
    private: '“Somebody called me, and knew what I bought last week.”',
    show: '“Was my name on the list? You do not know? How can you not know?”',
  };

  protected readonly incidents: Record<string, Incident> = {
    refunds: {
      on: 'staff',
      title: 'One of your staff sends money to strangers',
      detail: 'Two refunds of $90 every second, all night. That person is asleep. Somebody else has their password, from a page that looked exactly like yours.',
      seenBy: ['toThief'],
      warning: () => (limitsRefunds(this.live) ? 26 : 13),
      exposed: () => !cannotBeFooled(this.live),
      detour: { name: 'Change the password of that account', seconds: 12, result: 'The attacker was signed in before, and still is. The refunds go on.' },
      answers: [{ action: 'endSessions', name: 'Block the account, and end everything that it has open', seconds: 8 }],
      changes: () =>
        usesSignIn(this.live) ? setting(this.target, 'signIn', { proof: 'key' }, 'Let everybody sign in again, with a key in their computer', get(this.target, 'signIn', 'proof') === 'password' ? '$0.40 more per hour' : 'free') : [],
    },
    key: {
      on: 'link',
      title: 'Somebody else is using your key',
      detail: () =>
        `The attacker has found the key of the card company${hasVault(this.live) ? ' on the screen of a colleague' : ' in your code'}. With it, they can send money back from anywhere. They no longer need your system for that.`,
      seenBy: ['toThief'],
      warning: () => this.pace(changesKeys(this.live) ? 20 : 14),
      detour: { name: 'Delete the key from the code', seconds: 10, result: 'It is no longer in the code. It still works, and the attacker has it.' },
      answers: [preparedAnswer('newKey', () => hasVault(this.live), ['Replace the key in the vault, for every server at once', 6], ['Ask for a new key, and change it by hand on every server', 32])],
    },
    copying: {
      on: 'database',
      title: 'Somebody copies your customers, page by page',
      detail: () =>
        smallRights(this.live)
          ? 'An account of your support reads one customer after the other, much faster than a person could. It may only see a few of them, so this will take a while.'
          : 'An account of your support reads 50,000 customers at a time. It may see all two million of them.',
      seenBy: ['copied', 'databaseLoad'],
      warning: () => this.pace(smallRights(this.live) ? 18 : 11),
      detour: { name: 'Switch everything off', seconds: 14, result: 'Every shop was closed for a while. Now it is on again, and so are they.' },
      answers: [
        preparedAnswer('cutReader', () => hasLog(this.live), ['Find that account in the access log, and cut it off', 7], ['Compare all accounts by hand, and cut off the one that reads too much', 26]),
      ],
    },
    traces: {
      on: 'log',
      title: 'The records of last night are disappearing',
      detail: 'The attacker deletes the lines that show what they did. Without them, you can never tell your customers who was touched, and who was not.',
      seenBy: ['toThief', 'copied', 'errors', 'serverLoad'],
      warning: () => this.pace(13),
      exposed: () => !hasLog(this.live),
      detour: { name: 'Clean up all servers, and install them again', seconds: 14, result: 'They are very clean. So is the last trace of what happened.' },
      answers: [{ action: 'savedRecords', name: 'Copy what is left to a place that no account of yours can change', seconds: 10 }],
    },
    library: {
      on: 'app',
      title: 'A small library calls somebody at night',
      detail: 'An AI assistant suggested it, for the colours of the receipts. It reads every key on your servers, and sends them to an address that nobody knows.',
      seenBy: ['toThief', 'copied'],
      warning: 13,
      detour: { name: 'Remove the library, and go on', seconds: 10, result: 'It is gone, and it has already sent all of your keys.' },
      answers: [preparedAnswer('oldCode', () => hasVault(this.live), ['Go back a version, and replace all keys in the vault', 8], ['Go back a version, and replace every key by hand', 30])],
    },
    passwords: stolenPasswords({
      on: 'app',
      title: 'Somebody tries millions of passwords on your shops',
      detail: 'The list was stolen from another company. Many shops use the same password here, so some of them open.',
      seenBy: ['toThief', 'errors', 'serverLoad'],
      warning: 14,
      exposed: () => !blocks(this.live),
      changes: () => (has(this.live, 'firewall') ? setting(this.target, 'firewall', { mode: 'block' }, 'Let the web firewall refuse them') : []),
    }),
    locked: ransom({
      on: 'database',
      detail: 'Somebody has been inside for two weeks. Tonight they scrambled the database, and the newest backup with it. They ask for money to undo it.',
      seenBy: ['errors', 'databaseLoad'], warning: 6, hasBackups: () => canRestore(this.live) }),
  };

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  /** An attacker who is still inside from before gets to the next step in half the time. */
  private pace(seconds: number) {
    return this.striking('refunds') ? seconds / 2 : seconds;
  }

  protected advance() {}

  protected measure(): BreakInMetrics {
    const { live } = this;
    const busy = Math.min(1, 0.6 + this.time / 75);
    const guesses = this.striking('passwords') ? 1500 : 0;
    const copying = this.striking('copying');
    const serverLoad = (REQUESTS * busy + guesses) / (get<number>(live, 'app', 'count') * SERVER_REQUESTS);
    const full = databaseLoad(kit, live, 'database', { reads: 250 * busy + (copying ? 60 : 0), writes: 100 * busy, searches: 10 });
    const lockedOut = this.striking('locked') ? 0.9 : 0;
    return {
      requests: REQUESTS * busy + guesses,
      speedMs: Math.min(GIVE_UP_MS, 1200 + 30 * slowdown(serverLoad) + 40 * slowdown(full)),
      errorRate: 1 - served(serverLoad) * served(full) * (1 - lockedOut),
      toThief:
        (this.striking('refunds') ? REFUNDS * (limitsRefunds(live) ? LIMITED : 1) : 0) +
        (this.striking('key') ? 30_000 : 0) +
        (this.striking('library') ? 6000 : 0) +
        (this.striking('passwords') ? 2500 : 0),
      copied: (copying ? (smallRights(live) ? 200 : 5000) : 0) + (this.striking('library') ? 900 : 0),
      serverLoad,
      databaseLoad: full,
    };
  }

  protected breaches() {
    const { errorRate, toThief, copied } = this.metrics;
    // Early on, a new colleague is curious, and opens the list with all customers.
    const curious = this.time > 8 && this.time < 20 && !smallRights(this.live);
    // Once, a customer asks who has seen their data.
    const asked = this.time > 10 && this.time < 24 && !keepsLog(this.live);
    return [
      toThief > 0 && 'money',
      errorRate > limits.errorRate && 'errors',
      (copied > 0 || curious) && 'private',
      (asked || this.striking('traces')) && 'show',
    ].filter((breach) => breach !== false);
  }
  protected feelings(breaches: string[]) {
    return breaches;
  }
}
