import { build, type Parts } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { kit } from './kit';

function night(change: Parts = {}): Design {
  const parts: Parts = {
    shedder: null,
    app: { count: 6, scale: 'ahead', peak: 16, switch: 'ask', full: 'later' },
    ledger: { type: 'relational', size: 'L', busy: 'split' },
    queue: { remove: 'finished' },
    link: {},
    link2: {},
    releases: { tonight: 'closed' },
    monitoring: { signals: ['traffic', 'errors', 'wrong', 'serverLoad'] },
    ...change,
  };
  const front: [string, string][] = parts.shedder ? [['shoppers', 'shedder'], ['shedder', 'app']] : [['shoppers', 'app']];
  const lines: [string, string][] = [
    ...front,
    ['app', 'ledger'],
    ['app', 'link'],
    ['app', 'link2'],
    ['app', 'queue'],
    ['queue', 'link'],
    ['queue', 'link2'],
    ['link', 'cards'],
    ['link2', 'cards2'],
  ];
  return build(kit, parts, lines.filter((line) => line.every((id) => ['shoppers', 'cards', 'cards2'].includes(id) || parts[id])).filter(([from]) => parts[from] !== null));
}
const alert = answer('midnight', 'companyDown', 'hotShop', 'robots', 'release', 'asking', 'retries', 'queueStops');

export default {
  wins: [
    { name: 'enough servers before midnight', design: night(), play: alert },
    {
      name: 'fewer servers, and the extras go first',
      design: night({ shedder: { order: 'extras' }, app: { count: 6, scale: 'ahead', peak: 12, switch: 'ask', full: 'later' }, ledger: { type: 'document', size: 'L', busy: 'groups' } }),
      play: alert,
    },
  ],
  fails: [
    { name: 'automatic scaling', design: night({ app: { count: 6, scale: 'auto', peak: 24, switch: 'ask', full: 'later' } }), play: alert },
    { name: 'one card company', design: night({ link2: null, queue: null, app: { count: 6, scale: 'ahead', peak: 16 } }), play: alert },
    { name: 'open payments go to the second company', design: night({ queue: null, app: { count: 6, scale: 'ahead', peak: 16 } }), play: alert },
    { name: 'open for new code, and one account for each shop', design: night({ releases: null, ledger: { type: 'relational', size: 'M' } }), play: alert },
    { name: 'as many servers as it takes, all the time', design: night({ app: { count: 10, scale: 'ahead', peak: 24 }, queue: null }), play: alert },
  ],
} satisfies Examples;
