import { CONNECTION_PRICE } from '../../../../components/connections';
import { addMachines, SERVER_REQUESTS } from '../../../../components/server-group';
import { WORKER_PRICE } from '../../../../components/workers';
import { setting } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { served, slowdown } from '../../../../engine/flow';
import { IncidentRun, type Incident } from '../../../../engine/incidents';
import type { RunPlan } from '../../../../engine/plan';
import { TICKS_PER_SECOND } from '../../../../engine/run';
import { TIMEOUT_MS } from '../../../../engine/signal';
import { databaseLoad } from '../../network';
import {
  ASLEEP,
  get,
  isOrdered,
  keepsLines,
  kit,
  limits,
  LINES,
  MACHINES,
  MESSAGES,
  NOTIFIERS,
  PER_MACHINE,
  PER_NOTIFIER,
  usesDirectory,
  wakesPhones,
  type ChatMetrics,
} from './kit';

const OPENED_CHATS = 1000;
/** Without open lines, each phone asks this often. */
const ASK_SECONDS = 30;
/** What a machine loses if it has to look at every message there is. */
const HEARS_ALL = 0.3;
const NEVER = 900;

/** Messages have to arrive at once, once, and in order, on phones that come and go all the time. */
export class ChatRun extends IncidentRun<ChatMetrics> {
  /** Notifications that wait for a worker. */
  private sleeping = 0;

  protected readonly complaintTexts = {
    speed: '“I wrote ‘look out of the window’, and she looked ten minutes later.”',
    kept: '“It said ‘sent’. My friend never got it.”',
    order: '“He says ‘yes’, and I do not know to which question.”',
    asleep: '“I only see messages when I open the app. I missed the whole party.”',
  };

  protected readonly incidents: Record<string, Incident> = {
    brokenLines: {
      on: 'connections',
      title: 'A hundred thousand phones lost their line',
      detail: 'One machine stopped. All of its phones come back in the same second, find everything full, and try again at once.',
      seenBy: ['linesLoad', 'serverLoad', 'speed'],
      warning: 5,
      exposed: () => keepsLines(this.live) && get(this.live, 'connections', 'back') === 'atOnce',
      detour: { name: 'Restart the other machines as well', seconds: 12, result: 'Now all phones lost their line, and all of them come back at once.' },
      answers: [],
      changes: () => setting(this.target, 'connections', { back: 'spread' }, 'Let each phone wait a different moment before it comes back'),
    },
    hugeGroup: {
      on: 'connections',
      title: 'A group with 50,000 members will not stop talking',
      detail: 'It is about a football match. Each message has to go to 50,000 phones, and somebody writes one every second.',
      seenBy: ['linesLoad', 'speed'],
      warning: 14,
      hurts: () => this.metrics.linesLoad >= 0.95 || this.metrics.speedMs > limits.speedMs,
      answers: [{ action: 'groupsAsk', name: 'Let phones in very large groups fetch the messages when they look', seconds: 7 }],
      changes: () => addMachines(this.target, this.pending, 'connections', MACHINES, 'connection servers', CONNECTION_PRICE),
    },
    worm: {
      on: 'app',
      title: 'A message is sending itself',
      detail: '“Is this you in this video?” Whoever opens the link gives away their account, and it sends the same message to all their friends.',
      seenBy: ['messagesLoad', 'serverLoad', 'speed'],
      warning: 14,
      detour: { name: 'Warn everybody with a message', seconds: 12, result: 'It has a link too. Nobody knows anymore which message is real.' },
      stopgap: { name: 'Lock the accounts that send it', seconds: 3, holds: 22, result: 'Those are quiet. Others opened the link meanwhile.' },
      answers: [{ action: 'blockLink', name: 'Block that link in all messages, also in old ones', seconds: 7 }],
    },
    everyLetter: {
      on: 'messages',
      title: 'Every single letter is saved',
      detail: 'A developer released “is typing”, written with an AI assistant. It saves each letter in the database, although nobody needs it a second later.',
      seenBy: ['messagesLoad', 'speed'],
      warning: 14,
      detour: { name: 'Move to a larger database', seconds: 14, result: 'It is busy as well, with letters that nobody will ever read.' },
      answers: [{ action: 'onlyPass', name: 'Pass “is typing” on, and never save it', seconds: 7 }],
    },
    slowPhones: {
      on: 'notifier',
      title: 'Sleeping phones are hard to wake today',
      detail: 'The company that delivers notifications answers slowly. Each worker waits for it, and the queue grows.',
      seenBy: ['asleep'],
      warning: 8,
      exposed: () => wakesPhones(this.live),
      hurts: () => this.metrics.asleepDelay > limits.asleepDelay,
      answers: [{ action: 'oneForMany', name: 'Send one notification for several messages', seconds: 7 }],
      changes: () => addMachines(this.target, this.pending, 'notifier', NOTIFIERS, 'workers', WORKER_PRICE),
    },
    wrongClock: {
      on: 'app',
      title: 'Answers appear above the question',
      detail: 'Some phones have a clock that is wrong by minutes. Their messages jump to the wrong place in every chat.',
      seenBy: ['speed', 'asleep'],
      warning: 10,
      exposed: () => get(this.live, 'app', 'order') === 'phone',
      answers: [],
      changes: () => setting(this.target, 'app', { order: 'server' }, 'Give each message in a chat the next number'),
    },
  };

  constructor(design: Design, plan: RunPlan) {
    super(kit, design, plan);
  }

  protected advance() {
    if (!wakesPhones(this.live)) return;
    const slow = this.striking('slowPhones') ? 0.25 : 1;
    const wanted = ASLEEP * (this.solved('slowPhones') ? 0.3 : 1);
    this.sleeping = Math.max(0, this.sleeping + (wanted - get<number>(this.live, 'notifier', 'count') * PER_NOTIFIER * slow) / TICKS_PER_SECOND);
  }

  protected measure(): ChatMetrics {
    const { live } = this;
    const busy = Math.min(1, 0.6 + this.time / 75);
    const lines = keepsLines(live);
    const spreading = this.striking('worm') ? 1 + Math.min(4, this.strikingFor('worm') / 6) : 1;
    const messages = MESSAGES * busy * spreading;
    const returning = this.striking('brokenLines') ? 6000 : 0;
    const asking = lines ? 0 : (LINES * busy) / ASK_SECONDS;
    const requests = messages + OPENED_CHATS * busy + asking + returning;
    const serverLoad = (requests * 1.4) / (get<number>(live, 'app', 'count') * SERVER_REQUESTS);

    const machines = get<number>(live, 'connections', 'count');
    const linesLoad = lines
      ? (LINES * busy) / (machines * PER_MACHINE) +
        (usesDirectory(live) ? 0 : HEARS_ALL) +
        (this.striking('brokenLines') ? 0.5 : 0) +
        (this.striking('hugeGroup') ? 5 / machines : 0)
      : 0;
    const messagesLoad = databaseLoad(kit, live, 'messages', {
      writes: messages * (this.striking('everyLetter') ? 6 : 1),
      reads: OPENED_CHATS * busy + asking * 0.1,
    });

    const travel = 60 + 1.4 * (25 * slowdown(serverLoad) + 15 * slowdown(messagesLoad) + 15 * slowdown(linesLoad));
    return {
      requests,
      speedMs: Math.min(TIMEOUT_MS, lines ? travel : TIMEOUT_MS),
      errorRate: 1 - served(serverLoad) * served(messagesLoad),
      asleepDelay: wakesPhones(live) ? 2 + this.sleeping / (get<number>(live, 'notifier', 'count') * PER_NOTIFIER) : NEVER,
      serverLoad,
      linesLoad,
      messagesLoad,
    };
  }

  protected breaches() {
    const { speedMs, asleepDelay } = this.metrics;
    const early = this.time > 15 && this.time < 30;
    return [
      speedMs > limits.speedMs && 'speed',
      asleepDelay > limits.asleepDelay && 'asleep',
      // Servers restart now and then, and what was not saved is gone.
      early && get(this.live, 'app', 'confirm') === 'arrived' && 'kept',
      ((early && !isOrdered(this.live)) || this.striking('wrongClock')) && 'order',
    ].filter((breach) => breach !== false);
  }
  protected feelings(breaches: string[]) {
    return breaches;
  }
}
