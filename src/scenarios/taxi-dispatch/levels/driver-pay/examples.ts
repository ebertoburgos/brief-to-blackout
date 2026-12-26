import { build, type Parts } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { kit } from './kit';

const job = { count: 10, key: 'driver', write: 'replace', cents: 'total' };
const partner = { pace: 'limit', id: 'order', retry: 'wait' };

function night(change: Parts = {}): Design {
  const parts: Parts = {
    scheduler: { start: 'complete' },
    job,
    quality: { test: 'compare', then: 'hold' },
    ledger: { type: 'relational', size: 'M', entries: 'append' },
    partner,
    monitoring: { signals: ['finish', 'progress', 'wrong', 'ledgerLoad'] },
    ...change,
  };
  const amounts: [string, string][] = parts.quality ? [['job', 'quality'], ['quality', 'ledger']] : [['job', 'ledger']];
  return build(kit, parts, [['rides', 'job'], ['scheduler', 'job'], ...amounts, ['ledger', 'partner'], ['partner', 'bank']]);
}
const alert = answer('winter', 'release', 'refund', 'noAnswer', 'rerun', 'largeCompany');

export default {
  wins: [
    { name: 'ten machines and a relational ledger', design: night(), play: alert },
    { name: 'fifteen machines and a document ledger', design: night({ job: { ...job, count: 15 }, ledger: { type: 'document', size: 'M', entries: 'append' } }), play: alert },
  ],
  fails: [
    { name: 'a job that starts at 00:30', design: night({ scheduler: { start: 'clock' }, ledger: { type: 'relational', size: 'M', entries: 'change' } }), play: answer('winter', 'release') },
    { name: 'rounding after each ride', design: night({ job: { ...job, cents: 'each' }, quality: null }), play: answer('release', 'refund') },
    { name: 'the first settings of every part', design: night({ scheduler: {}, job: {}, quality: {}, ledger: { type: 'relational', size: 'M' }, partner: {} }), play: alert },
    { name: 'two machines for the whole night', design: night({ job: { ...job, count: 2 } }) },
  ],
} satisfies Examples;
