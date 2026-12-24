import { database } from '../../../../components/database';
import { partnerConnector, publishingJob } from '../../../../components/delivery';
import { fileStorage } from '../../../../components/file-storage';
import { monitoring } from '../../../../components/monitoring';
import { cdn } from '../../../../components/regions';
import { users } from '../../../../components/users';
import type { Kit } from '../../../../engine/component';
import { connected, has, settingsOf, type Design } from '../../../../engine/design';
import { load, percent, type Metrics, type Signal } from '../../../../engine/signal';
import { way } from '../../../../engine/wiring';
import { checkWiring, errorSignal, speedSignal } from '../../site';

export interface DeliveryMetrics extends Metrics {
  /** The share of today’s results that pages show. */
  published: number;
  paid: number;
  /** Payments made twice, as a share of all. */
  doubled: number;
  resultsLoad: number;
  reportLoad: number;
}

/** One second of the run is half a minute, from 06:00 to 08:00. */
export const timeOfMorning = (second: number) => {
  const minutes = 6 * 60 + Math.floor(second / 2);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
};
export const RESULTS = 2_000_000;
export const PARTNER_LIMIT = 500;
export const PAGE_REQUESTS = 600;
/** 07:15 and 07:50. */
export const deadlines = { published: 150, paid: 220 };
export const limits = { speedMs: 200, errorRate: 0.01 };

const signals: Record<string, Signal<DeliveryMetrics>> = {
  speed: speedSignal(limits.speedMs),
  errors: errorSignal(limits.errorRate),
  published: { name: 'Today’s results in the app', short: 'Copied', on: 'publisher', value: (m) => m.published, text: (m) => percent(m.published) },
  paid: { name: 'Payments made', short: 'Paid', on: 'partner', value: (m) => m.paid, text: (m) => percent(m.paid) },
  doubled: {
    name: 'Payments made twice',
    short: 'Twice',
    on: 'bank',
    value: (m) => m.doubled,
    text: (m) => Math.round(m.doubled * RESULTS).toLocaleString('en'),
    limit: () => 0.000001,
  },
  resultsLoad: load('Load of the results database', 'Load', 'results', (m) => m.resultsLoad),
  reportLoad: load('Load of the report database', 'Load', 'warehouse', (m) => m.reportLoad),
};

const results = database({
  name: 'Results database',
  summary: 'Holds the finished results, so a page can fetch its own.',
  chooserTitle: 'Choose a database for the results that pages show',
  types: ['relational', 'document', 'keyValue', 'wideColumn', 'timeSeries', 'columnar'],
  rank: 45,
  spot: { x: 640, y: 120 },
});

export const kit: Kit = {
  components: {
    warehouse: {
      ...users('Report database', 'Column storage with everything that creators earned. New results are ready at 06:00.', '2 million new results', { spot: { x: 210, y: 240 }, rank: 28 }),
      icon: 'columns',
    },
    viewers: users('Creator pages', 'Creators open the page with their earnings, mostly in the morning.', '600 pages per second', { spot: { x: 0, y: 60 }, rank: 27 }),
    bank: {
      ...users('Payment company', 'Pays the creators. It accepts 500 calls per second, and refuses the rest.', 'Up to 500 calls/s', { spot: { x: 640, y: 380 }, rank: 60, sends: false }),
      icon: 'partner',
    },
    publisher: publishingJob({ spot: { x: 430, y: 240 } }),
    results: { ...results, fields: results.fields.filter((field) => field.key !== 'space') },
    storage: fileStorage({ summary: 'Holds one small file for each page, with everything that it shows.', rank: 46, describe: () => 'A file for each page', spot: { x: 640, y: 0 } }),
    cdn: cdn({ rank: 40, fields: [], defaults: {}, describe: () => 'Copies of files', spot: { x: 430, y: 0 } }),
    partner: partnerConnector({ spot: { x: 430, y: 380 } }),
    monitoring: monitoring(['speed', 'published', 'paid'], { spot: { x: 0, y: 380 } }),
  },
  signals,
  ways: [
    way('warehouse', 'publisher', 'the new results'),
    way('warehouse', 'partner', 'the payments'),
    way('partner', 'bank', 'the payments, one call at a time'),
    way('publisher', 'results', 'the results of each creator'),
    way('publisher', 'storage', 'a file for each page'),
    way('viewers', 'results', 'the questions of each page'),
    way('viewers', 'storage', 'the requests for files'),
    way('viewers', 'cdn', 'the requests for files'),
    way('viewers', 'warehouse', 'the questions of each page'),
    way('cdn', 'storage', 'files that it does not have yet'),
  ],
  connected(design, { from, to }) {
    // Pages read from one place, so a new one takes over from the report database.
    return from === 'viewers' && to !== 'warehouse'
      ? { ...design, connections: design.connections.filter((link) => link.from !== 'viewers' || link.to === to) }
      : design;
  },
  holdsData: (design, id) => ['results', 'storage'].includes(id) && design.connections.some((link) => link.to === id),
  check(design) {
    if (!design.connections.some((link) => link.from === 'viewers')) return { blocking: true, text: 'Creator pages have nothing to show yet' };
    const check = checkWiring(kit, design, []);
    if (check.blocking) return check;
    if (has(design, 'publisher') && !publishes(design)) return { blocking: false, text: 'Creator pages do not read what your publishing job copies' };
    if (readsFrom(design) !== 'warehouse' && !publishes(design)) return { blocking: false, text: 'New results do not reach the creator pages yet' };
    return pays(design) ? check : { blocking: false, text: 'For now, nobody sends the payments' };
  },
};

export const get = <T>(design: Design, id: string, key: string) => settingsOf(kit, design, id)[key] as T;
/** Where pages get their results. Files can come through the CDN or straight from storage. */
export function readsFrom(design: Design): 'warehouse' | 'results' | 'files' | undefined {
  if (connected(design, 'viewers', 'cdn') && connected(design, 'cdn', 'storage')) return 'files';
  if (connected(design, 'viewers', 'storage')) return 'files';
  return (['results', 'warehouse'] as const).find((id) => connected(design, 'viewers', id));
}
export const publishes = (design: Design) => {
  const place = readsFrom(design);
  return (
    connected(design, 'warehouse', 'publisher') &&
    ((place === 'results' && connected(design, 'publisher', 'results')) || (place === 'files' && connected(design, 'publisher', 'storage')))
  );
};
export const pays = (design: Design) => connected(design, 'warehouse', 'partner') && connected(design, 'partner', 'bank');
