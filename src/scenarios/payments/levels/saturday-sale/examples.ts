import { build, type Parts } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { kit } from './kit';

const sale = (change: Parts = {}): Design => {
  const parts: Parts = {
    app: { count: 5, wait: 'approval', limit: 'wait' },
    link: {},
    database: { type: 'relational', size: 'M' },
    queue: { remove: 'finished', tries: 'three', order: 'fair' },
    workers: { count: 15 },
    failed: {},
    monitoring: { signals: ['speed', 'openLoad', 'lost', 'delay'] },
    ...change,
  };
  const lines: [string, string][] = [
    ['shoppers', 'app'], ['app', 'link'], ['link', 'cards'], ['app', 'database'],
    ['app', 'queue'], ['queue', 'workers'], ['queue', 'failed'], ['workers', 'link'],
  ];
  return build(kit, parts, lines.filter(([from, to]) => parts[from] !== null && parts[to] !== null));
};
const alert = answer('slowCards', 'release', 'poison', 'serverDown', 'workerStops', 'offers', 'expiring');

export default {
  wins: [
    { name: 'quick answers, and a safe queue for the rest', design: sale(), play: alert },
    {
      name: 'a time limit, and a person who watches the queue',
      design: sale({ app: { count: 5, wait: 'approval', limit: 'short' }, queue: { remove: 'finished', tries: 'forever', order: 'arrival' }, failed: null, database: { type: 'document', size: 'M' }, workers: { count: 20 } }),
      play: alert,
    },
  ],
  fails: [
    { name: 'everything while the shopper waits', design: sale({ app: { count: 5 }, queue: null, workers: null, failed: null }), play: alert },
    { name: 'two servers', design: sale({ app: { count: 2, wait: 'approval', limit: 'short' } }), play: alert },
    { name: 'nobody collects', design: sale({ queue: null, workers: null, failed: null }) },
    { name: 'far too few workers', design: sale({ workers: { count: 5 }, queue: {}, app: { count: 5, wait: 'approval' } }) },
  ],
} satisfies Examples;
