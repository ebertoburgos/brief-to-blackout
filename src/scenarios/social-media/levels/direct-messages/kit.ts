import { cache } from '../../../../components/cache';
import { choice } from '../../../../components/choice';
import { connectionServers } from '../../../../components/connections';
import { monitoring } from '../../../../components/monitoring';
import { queue } from '../../../../components/queue';
import { serverGroup } from '../../../../components/server-group';
import { users } from '../../../../components/users';
import { workers } from '../../../../components/workers';
import { checkWiring } from '../../../../engine/building';
import type { Kit } from '../../../../engine/component';
import { connected, has, type Design } from '../../../../engine/design';
import { load, milliseconds, type Metrics, type Signal } from '../../../../engine/signal';
import { way } from '../../../../engine/wiring';
import { MANY, reader, records } from '../../network';

export interface ChatMetrics extends Metrics {
  /** Seconds until a phone that is switched off or asleep gets a notification. */
  asleepDelay: number;
  serverLoad: number;
  linesLoad: number;
  messagesLoad: number;
}

export const LINES = 1_500_000;
export const PER_MACHINE = 100_000;
export const MESSAGES = 4000;
/** Messages per second for people who are not in the app. */
export const ASLEEP = 1000;
export const PER_NOTIFIER = 200;
export const limits = { speedMs: 500, asleepDelay: 30 };
export const SERVERS = [2, 4, 6, 8, 10];
export const MACHINES = [5, 10, 15, 20, 25, 30, 35];
export const NOTIFIERS = [2, 4, 6, 8, 12, 16];
const LONGEST = 600;
export const waiting = (seconds: number) => (seconds >= LONGEST ? 'never' : seconds < 90 ? `${Math.round(seconds)} s` : `${(seconds / 60).toFixed(1)} min`);

const signals: Record<string, Signal<ChatMetrics>> = {
  speed: {
    name: 'Time until a message arrives',
    short: 'Arrives in',
    on: MANY,
    value: (m) => m.speedMs,
    text: (m) => milliseconds(m.speedMs),
    limit: () => limits.speedMs,
  },
  asleep: {
    name: 'Time until a sleeping phone hears of it',
    short: 'Sleeping',
    on: MANY,
    value: (m) => Math.min(m.asleepDelay, 3 * limits.asleepDelay),
    text: (m) => waiting(m.asleepDelay),
    limit: () => limits.asleepDelay,
  },
  linesLoad: load('Load of the connection servers', 'Load', 'connections', (m) => m.linesLoad),
  serverLoad: load('Server load', 'Load', 'app', (m) => m.serverLoad),
  messagesLoad: load('Load of the message database', 'Load', 'messages', (m) => m.messagesLoad),
};

export const kit: Kit = {
  components: {
    people: users('People', 'They write to each other, one to one or in groups. Most phones are asleep in a pocket.', '1.5 million in the app'),
    app: serverGroup(SERVERS, {
      defaults: { count: 6, confirm: 'arrived', order: 'phone', repeats: 'show' },
      fields: [
        choice('confirm', 'Tell the sender “sent”', { arrived: 'As soon as a server has the message', saved: 'When the message is saved' }),
        choice('order', 'Messages of a chat are in order of', { phone: 'The clock of each phone', server: 'A number that your servers give them' }),
        choice('repeats', 'When the same message comes twice', { show: 'Show it twice', skip: 'Notice its ID, and skip it' }),
      ],
      spot: { x: 220, y: 120 },
    }),
    connections: connectionServers({
      counts: MACHINES,
      facts: ({ count }) => [{ name: 'Keep open', value: `${((count as number) * PER_MACHINE).toLocaleString('en')} lines` }],
      spot: { x: 640, y: 20 },
    }),
    directory: cache({
      name: 'Phone directory',
      summary: 'Remembers which connection server has the line to which phone. Without it, every message is sent to all of them.',
      price: () => 1.4,
      priceNote: '$1.40',
      describe: () => 'Which phone is where',
      spot: { x: 430, y: 0 },
    }),
    messages: records({
      name: 'Message database',
      summary: 'Holds every message of every chat.',
      chooserTitle: 'Choose a database for the messages',
      types: ['relational', 'document', 'keyValue', 'wideColumn', 'timeSeries', 'columnar'],
      spot: { x: 640, y: 160 },
    }),
    queue: queue({ summary: 'Holds notifications for phones that are asleep, until a worker is free.', describe: () => 'Notifications', turns: 'One notification per person in turn', spot: { x: 430, y: 280 } }),
    notifier: workers({
      name: 'Notification workers',
      summary: 'Wake up phones that are asleep, through the companies that make them.',
      counts: NOTIFIERS,
      facts: ({ count }) => [{ name: 'Wake up', value: `${((count as number) * PER_NOTIFIER).toLocaleString('en')} phones per second` }],
      spot: { x: 640, y: 300 },
    }),
    monitoring: monitoring(['speed', 'asleep'], { spot: { x: 0, y: 320 } }),
  },
  signals,
  ways: [
    way('people', 'app', 'new messages'),
    way('app', 'connections', 'messages for phones that are in the app'),
    way('app', 'directory', 'which phone is on which machine'),
    way('app', 'messages', 'every message'),
    way('app', 'queue', 'notifications for phones that are asleep'),
    way('queue', 'notifier', 'notifications for phones that are asleep'),
  ],
  holdsData: (design, id) => id === 'messages' && connected(design, 'app', id),
  check(design) {
    const check = checkWiring(kit, design, [
      { link: ['people', 'app'], text: 'People cannot reach your servers yet' },
      { link: ['app', 'messages'], text: 'Your servers need a database for the messages' },
    ]);
    return check.blocking || has(design, 'connections') ? check : { blocking: false, text: 'For now, each phone asks for news every 30 seconds' };
  },
};

export const get = reader(kit);
export const keepsLines = (design: Design) => connected(design, 'app', 'connections');
export const usesDirectory = (design: Design) => connected(design, 'app', 'directory');
export const wakesPhones = (design: Design) => connected(design, 'app', 'queue') && connected(design, 'queue', 'notifier');
/** Messages arrive once, and in the order in which they were written. */
export const isOrdered = (design: Design) => get(design, 'app', 'order') === 'server' && get(design, 'app', 'repeats') === 'skip';
