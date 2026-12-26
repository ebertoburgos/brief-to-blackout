import { build, type Parts } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { kit } from './kit';

const books = (change: Parts = {}): Design => {
  const parts: Parts = {
    app: { count: 3, balance: 'ledger' },
    ledger: { type: 'relational', size: 'L', entries: 'append', together: 'once', busy: 'split', id: 'payment' },
    replica: {},
    monitoring: { signals: ['delay', 'unexplained', 'overdrawn', 'ledgerLoad'] },
    ...change,
  };
  const lines: [string, string][] = [
    ['shoppers', 'app'], ['shops', 'app'], ['app', 'ledger'], ['ledger', 'replica'], ['app', 'replica'], ['app', 'cache'],
  ];
  return build(kit, parts, lines.filter((line) => line.every((id) => id.startsWith('shop') || parts[id])));
};
const alert = answer('halfWritten', 'script', 'doubleOut', 'repeat', 'rounding', 'monthEnd');

export default {
  wins: [
    { name: 'a fee account in ten parts, and a copy for questions', design: books(), play: alert },
    {
      name: 'fees in groups, and a cache that follows the ledger',
      design: books({ replica: null, cache: { fresh: 'change' }, ledger: { type: 'document', size: 'L', entries: 'append', together: 'once', busy: 'groups', id: 'none' } }),
      play: alert,
    },
  ],
  fails: [
    { name: 'one number for each shop', design: books({ ledger: { type: 'relational', size: 'L' }, app: { count: 3 } }) },
    { name: 'a database that only writes fast', design: books({ ledger: { type: 'wideColumn', size: 'L', entries: 'append', together: 'once', busy: 'split', id: 'payment' } }), play: alert },
    { name: 'balances from an old copy', design: books({ replica: null, cache: {}, app: { count: 3 } }), play: alert },
    { name: 'a ledger that is too small', design: books({ ledger: { type: 'relational', size: 'S', entries: 'append', together: 'once', busy: 'split', id: 'payment' } }), play: alert },
  ],
} satisfies Examples;
