import { build, type Parts } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { kit } from './kit';

const ready = { count: 6, scale: 'ahead', peak: 20, centres: 'two' };
function night(change: Parts = {}): Design {
  const parts: Parts = {
    shedder: null,
    app: ready,
    database: { type: 'relational', size: 'L', copy: 'other' },
    prices: { limit: 'cap' },
    payments: { tries: 'forever' },
    releases: { tonight: 'closed' },
    monitoring: { signals: ['errors', 'speed', 'highest', 'serverLoad', 'traffic'] },
    ...change,
  };
  const front: [string, string][] = parts.shedder ? [['riders', 'shedder'], ['drivers', 'shedder'], ['shedder', 'app']] : [['riders', 'app'], ['drivers', 'app']];
  const money: [string, string][] = parts.payments ? [['app', 'payments'], ['payments', 'bank']] : [['app', 'bank']];
  return build(kit, parts, [...front, ['app', 'database'], ['app', 'prices'], ...money]);
}
const alert = answer('midnight', 'ghosts', 'fireworks', 'centre', 'bankDown', 'network', 'robots');

export default {
  wins: [
    { name: 'enough servers before midnight', design: night(), play: alert },
    {
      name: 'fewer servers, and the extras go first',
      design: night({ shedder: { order: 'rides' }, app: { ...ready, peak: 12 }, database: { type: 'keyValue', size: 'L', copy: 'other' } }),
      play: alert,
    },
  ],
  fails: [
    { name: 'automatic scaling', design: night({ app: { ...ready, scale: 'auto', peak: 28, centres: 'one' } }), play: alert },
    { name: 'servers for a normal evening', design: night({ app: { count: 6 }, prices: {}, releases: null }), play: alert },
    { name: 'no limit for the price, and one of everything', design: night({ app: { ...ready, centres: 'one' }, prices: {}, database: { type: 'relational', size: 'L' }, payments: null, releases: null }), play: alert },
    { name: 'as many servers as it takes', design: night({ app: { count: 10, scale: 'ahead', peak: 28 }, prices: {}, database: { type: 'relational', size: 'M' }, payments: null }), play: alert },
  ],
} satisfies Examples;
