import { choice } from '../../../../components/choice';
import { monitoring } from '../../../../components/monitoring';
import { serverGroup } from '../../../../components/server-group';
import { eventStream, streamProcessor } from '../../../../components/stream';
import { users } from '../../../../components/users';
import { checkWiring } from '../../../../engine/building';
import type { Kit } from '../../../../engine/component';
import { connected, type Design } from '../../../../engine/design';
import { load, type Metrics, type Signal } from '../../../../engine/signal';
import { way } from '../../../../engine/wiring';
import { MANY, reader, records } from '../../network';

export interface TrendMetrics extends Metrics {
  /** Seconds since the newest post that the list knows about. */
  listAge: number;
  /** The share of the list that is there every day, such as “good morning”. */
  everyday: number;
  /** The share of the list that robots have put there. */
  pushed: number;
  processorLoad: number;
  memory: number;
  listsLoad: number;
}

export const WORDS = 40_000;
export const PER_MACHINE = 5000;
export const limits = { listAge: 60, everyday: 0.2, pushed: 0.05 };
export const MACHINES = [2, 5, 10, 15, 20];
const LONGEST = 900;
export const lateness = (seconds: number) => (seconds >= LONGEST ? 'over 15 min' : seconds < 90 ? `${Math.round(seconds)} s` : `${(seconds / 60).toFixed(1)} min`);
const share = (value: number) => `${Math.round(value * 100)}%`;

const signals: Record<string, Signal<TrendMetrics>> = {
  listAge: {
    name: 'How old the list is',
    short: 'Old',
    on: 'app',
    value: (m) => Math.min(m.listAge, 3 * limits.listAge),
    text: (m) => lateness(m.listAge),
    limit: () => limits.listAge,
  },
  everyday: {
    name: 'Subjects that are on the list every day',
    short: 'Every day',
    on: MANY,
    value: (m) => m.everyday,
    text: (m) => share(m.everyday),
    limit: () => limits.everyday,
  },
  pushed: {
    name: 'Subjects that robots put on the list',
    short: 'Robots',
    on: MANY,
    value: (m) => m.pushed,
    text: (m) => share(m.pushed),
    limit: () => limits.pushed,
  },
  processorLoad: load('Busiest machine of the processor', 'Busiest', 'processor', (m) => m.processorLoad),
  memory: load('Memory of the processor', 'Memory', 'processor', (m) => m.memory),
  listsLoad: load('Load of the lists database', 'Load', 'lists', (m) => m.listsLoad),
};

const TYPES = ['relational', 'document', 'keyValue', 'wideColumn', 'timeSeries', 'columnar'] as const;

export const kit: Kit = {
  components: {
    people: users('People', 'They write about everything that happens, often before the news does.', '40,000 words per second'),
    app: serverGroup([4, 6, 8], { defaults: { count: 4 }, spot: { x: 200, y: 120 } }),
    database: records({
      summary: 'Holds accounts and posts.',
      chooserTitle: 'Choose a database for accounts and posts',
      types: [...TYPES],
      spot: { x: 410, y: 0 },
    }),
    stream: eventStream({
      summary: 'Keeps a list of all words that people write, in order. Many readers can follow it, each at its own speed.',
      keys: { subject: 'The same subject', person: 'The same person' },
      spot: { x: 410, y: 130 },
    }),
    processor: streamProcessor({
      counts: MACHINES,
      summary: 'Machines that count subjects, and decide what is on the list. Each partition of a stream is read by one machine.',
      defaults: { list: 'most', counted: 'posts', memory: 'exact', place: 'one' },
      facts: ({ count }) => [
        { name: 'Handle', value: `${((count as number) * PER_MACHINE).toLocaleString('en')} words per second with ease` },
        { name: 'Memory', value: `${(count as number) * 0.5} GB for counting` },
      ],
      fields: [
        choice('list', 'On the list is what', { most: 'Was used most since midnight', growth: 'Grew most in the last hour, compared with a normal day' }, 3),
        choice('counted', 'For each subject, count', { posts: 'All posts', people: 'Different people' }, 3),
        choice('memory', 'Count', { exact: 'Every subject exactly, however rare', estimate: 'Popular ones exactly, and rare ones roughly' }, 3),
        choice('place', 'Make', { one: 'One list for the whole world', each: 'A list for each country' }, 3),
      ],
      spot: { x: 620, y: 130 },
    }),
    lists: records({
      name: 'Lists database',
      summary: 'Holds the finished lists, which the app shows to everybody.',
      chooserTitle: 'Choose a database for the finished lists',
      types: [...TYPES],
      icon: 'chart',
      rank: 45,
      spot: { x: 830, y: 130 },
    }),
    monitoring: monitoring(['listAge', 'processorLoad'], { spot: { x: 0, y: 340 } }),
  },
  signals,
  ways: [
    way('people', 'app', 'new posts, and the question what is trending'),
    way('app', 'database', 'accounts and posts'),
    way('app', 'stream', 'every word'),
    way('app', 'lists', 'the finished lists', 'taken'),
    way('stream', 'processor', 'every word'),
    way('processor', 'lists', 'the finished lists', 'needed'),
  ],
  holdsData: (design, id) => id === 'database' && connected(design, 'app', id),
  check(design) {
    const check = checkWiring(kit, design, [
      { link: ['people', 'app'], text: 'People cannot reach your servers yet' },
      { link: ['app', 'database'], text: 'Your servers need a database for accounts and posts' },
    ]);
    return check.blocking || makesLists(design) ? check : { blocking: false, text: 'For now, nobody knows what is trending' };
  },
};

export const get = reader(kit);
export const makesLists = (design: Design) =>
  connected(design, 'app', 'stream') && connected(design, 'stream', 'processor') && connected(design, 'processor', 'lists') && connected(design, 'app', 'lists');
/** The machines that have something to do. */
export const readers = (design: Design) => Math.min(get<number>(design, 'processor', 'count'), get<number>(design, 'stream', 'partitions'));
