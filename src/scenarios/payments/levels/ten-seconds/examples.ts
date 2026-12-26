import { build, type Parts } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { kit } from './kit';

const LINES: [string, string][] = [
  ['people', 'router'], ['router', 'app'], ['app', 'ledger'], ['app', 'screening'], ['app', 'bankLink'], ['bankLink', 'banks'],
];
const transfers = (change: Parts = {}): Design => {
  const parts: Parts = {
    router: {},
    app: { count: 6, name: 'check' },
    ledger: { type: 'relational', size: 'L', home: 'home' },
    screening: { when: 'daily' },
    bankLink: { unknown: 'hold' },
    monitoring: { signals: ['seconds', 'errors', 'twice', 'serverLoad'] },
    ...change,
  };
  const lines: [string, string][] = parts.router ? LINES : [['people', 'app'], ...LINES.slice(2)];
  return build(kit, parts, lines);
};
const alert = answer('twoPlaces', 'tableChange', 'regionCut', 'noAnswer', 'newList', 'wrongName', 'oldRate');

export default {
  wins: [
    { name: 'a home region for each person', design: transfers(), play: alert },
    { name: 'two of three regions agree', design: transfers({ ledger: { type: 'document', size: 'L', home: 'majority' } }), play: alert },
  ],
  fails: [
    { name: 'every region accepts everything', design: transfers({ ledger: { type: 'relational', size: 'L', home: 'any' }, bankLink: {} }) },
    { name: 'one region for the whole world', design: transfers({ router: null, ledger: { type: 'relational', size: 'L', home: 'one' } }), play: alert },
    { name: 'names are compared during each transfer', design: transfers({ screening: { when: 'each' }, app: { count: 6 } }), play: alert },
    { name: 'the first settings of every part', design: transfers({ app: {}, ledger: { type: 'relational', size: 'S' }, screening: {}, bankLink: {} }) },
  ],
} satisfies Examples;
