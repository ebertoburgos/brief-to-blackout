import { build, type Parts } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { kit } from './kit';

const morning = (change: Parts = {}): Design => {
  const parts: Parts = {
    storage: { again: 'replace' },
    scheduler: { start: 'complete' },
    job: { count: 15, key: 'payment', match: 'group', open: 'later', compare: 'both' },
    quality: { test: 'compare', then: 'hold' },
    reports: { type: 'columnar' },
    monitoring: { signals: ['finish', 'progress', 'unmatched', 'open'] },
    ...change,
  };
  const checks: [string, string][] = parts.quality ? [['job', 'quality'], ['quality', 'reports']] : [['job', 'reports']];
  return build(kit, parts, [['bank', 'storage'], ['storage', 'job'], ['books', 'job'], ['scheduler', 'job'], ...checks, ['reports', 'finance']]);
};
const alert = answer('lateFile', 'hundred', 'twice', 'dropped', 'largeShop', 'corrected');

export default {
  wins: [
    { name: 'the file starts the job, and nothing leaves unchecked', design: morning(), play: alert },
    {
      name: 'a fixed time, more machines, and somebody who watches',
      design: morning({ scheduler: { start: 'clock' }, job: { count: 20, key: 'payment', match: 'group', open: 'later', compare: 'both' }, reports: { type: 'relational' } }),
      play: alert,
    },
  ],
  fails: [
    { name: 'the first settings of every part', design: morning({ storage: {}, scheduler: {}, job: {}, quality: {} }), play: alert },
    { name: 'one line of the bank for each payment', design: morning({ job: { count: 15, key: 'payment', open: 'error' } }), play: alert },
    { name: 'far too few machines', design: morning({ job: { count: 2, key: 'payment', match: 'group', open: 'later', compare: 'both' }, quality: null }), play: alert },
    { name: 'nobody checks, and nobody watches', design: morning({ storage: {}, scheduler: {}, quality: null, monitoring: null }) },
  ],
} satisfies Examples;
