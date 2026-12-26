import { apiGateway } from '../../../../components/api-gateway';
import { contentFilter, reviewDesk } from '../../../../components/moderation';
import { monitoring } from '../../../../components/monitoring';
import { serverGroup } from '../../../../components/server-group';
import { users } from '../../../../components/users';
import { checkWiring, putInFront } from '../../../../engine/building';
import type { Kit } from '../../../../engine/component';
import { connected, has, type Design } from '../../../../engine/design';
import { speedSignal } from '../../../../engine/service';
import { load, type Metrics, type Signal } from '../../../../engine/signal';
import { way } from '../../../../engine/wiring';
import { MANY, reader, records } from '../../network';

export interface SafetyMetrics extends Metrics {
  /** Minutes until a harmful post is gone. */
  harmMinutes: number;
  /** The share of good posts that were removed. */
  wrong: number;
  /** How much of their day the reviewers need. */
  reviewLoad: number;
  serverLoad: number;
}

export const DOUBTFUL = 20_000;
export const PER_PERSON = 500;
export const limits = { speedMs: 500, harmMinutes: 10, wrong: 0.005 };
export const SERVERS = [3, 4, 6, 8];
export const REVIEWERS = [10, 20, 30, 40, 50, 60, 80];
const LONGEST = 120;
export const minutes = (value: number) => (value >= LONGEST ? 'over 2 hours' : `${value < 10 ? value.toFixed(1) : Math.round(value)} min`);

const signals: Record<string, Signal<SafetyMetrics>> = {
  speed: speedSignal(MANY, limits.speedMs),
  harm: {
    name: 'Time until a harmful post is gone',
    short: 'Harm stays',
    on: MANY,
    value: (m) => Math.min(m.harmMinutes, 3 * limits.harmMinutes),
    text: (m) => minutes(m.harmMinutes),
    limit: () => limits.harmMinutes,
  },
  wrong: {
    name: 'Good posts that were removed',
    short: 'By mistake',
    on: 'filter',
    value: (m) => m.wrong,
    text: (m) => `${(m.wrong * 100).toFixed(1)}%`,
    limit: () => limits.wrong,
  },
  reviewLoad: load('Work for the review desk', 'Work', 'review', (m) => m.reviewLoad),
  serverLoad: load('Server load', 'Load', 'app', (m) => m.serverLoad),
};

export const kit: Kit = {
  components: {
    people: users('People', 'They write two million posts a day. Nearly all of them are fine.', '2 million posts a day'),
    gateway: apiGateway({ limitName: '10 posts an hour', spot: { x: 200, y: 0 } }),
    app: serverGroup(SERVERS, { defaults: { count: 4 }, spot: { x: 220, y: 130 } }),
    filter: contentFilter({ spot: { x: 440, y: 20 } }),
    database: records({
      summary: 'Holds accounts and posts.',
      chooserTitle: 'Choose a database for accounts and posts',
      types: ['relational', 'document', 'keyValue', 'columnar'],
      spot: { x: 440, y: 260 },
    }),
    review: reviewDesk({ counts: REVIEWERS, perDay: PER_PERSON, spot: { x: 660, y: 130 } }),
    monitoring: monitoring(['speed', 'harm'], { spot: { x: 0, y: 320 } }),
  },
  signals,
  ways: [
    way('people', 'gateway', 'all requests'),
    way('people', 'app', 'all requests'),
    way('gateway', 'app', 'the requests it lets through'),
    way('app', 'database', 'accounts and posts'),
    way('app', 'filter', 'every new post', 'taken'),
    way('app', 'review', 'posts that people have reported', 'optional'),
    way('filter', 'review', 'posts that it is not sure about', 'optional'),
  ],
  connected: (design, { from, to }) => (from === 'people' && to === 'gateway' ? putInFront(design, 'people', 'gateway') : design),
  holdsData: (design, id) => id === 'database' && connected(design, 'app', id),
  check(design) {
    const check = checkWiring(kit, design, [
      { link: connected(design, 'gateway', 'app') ? ['people', 'gateway'] : ['people', 'app'], text: 'People cannot reach your servers yet' },
      { link: ['app', 'database'], text: 'Your servers need a database for accounts and posts' },
    ]);
    if (check.blocking) return check;
    if (connected(design, 'gateway', 'app') && connected(design, 'people', 'app')) return { blocking: false, text: 'Some requests go around your API gateway' };
    if (!has(design, 'filter') && !has(design, 'review')) return { blocking: false, text: 'For now, nobody looks at what people post' };
    if (has(design, 'filter') && has(design, 'review') && get(design, 'filter', 'doubt') === 'ask' && !asksPeople(design))
      return { blocking: false, text: 'Your filter leaves decisions to people, and cannot reach them' };
    return check;
  },
};

export const get = reader(kit);
export const filters = (design: Design) => connected(design, 'app', 'filter');
export const hasDesk = (design: Design) => connected(design, 'app', 'review') || connected(design, 'filter', 'review');
/** What the filter is not sure about goes to a person. */
export const asksPeople = (design: Design) => filters(design) && connected(design, 'filter', 'review') && get(design, 'filter', 'doubt') === 'ask';
export const limitsEach = (design: Design) =>
  connected(design, 'people', 'gateway') && connected(design, 'gateway', 'app') && !connected(design, 'people', 'app') && get(design, 'gateway', 'perUser') === 'limited';
export const hearsObjections = (design: Design) => hasDesk(design) && get(design, 'review', 'objections') === 'person';
