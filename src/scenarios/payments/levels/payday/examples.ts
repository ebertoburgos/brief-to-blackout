import { build, type Parts } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { kit } from './kit';

const payday = (change: Parts = {}): Design => {
  const parts: Parts = {
    scheduler: { start: 'clock' },
    payout: { count: 6, reserve: 'part', again: 'last' },
    approval: { hold: 'odd', fresh: 'wait' },
    bankLink: { pace: 'limit', id: 'order' },
    monitoring: { signals: ['finish', 'progress', 'wrong', 'unseen'] },
    ...change,
  };
  const out: [string, string][] = parts.approval ? [['payout', 'approval'], ['approval', 'bankLink']] : [['payout', 'bankLink']];
  return build(kit, parts, [['ledger', 'payout'], ['scheduler', 'payout'], ...out, ['bankLink', 'bank']]);
};
const alert = answer('newAccount', 'restart', 'fees', 'returned', 'refunds', 'closesEarly', 'desk');

export default {
  wins: [
    { name: 'one run that can go on where it stopped', design: payday(), play: alert },
    { name: 'four small runs with a number for each payout', design: payday({ scheduler: { start: 'runs' }, payout: { count: 8, reserve: 'part', again: 'start' } }), play: alert },
  ],
  fails: [
    { name: 'a person looks at everything', design: payday({ approval: { hold: 'all', fresh: 'wait' } }), play: alert },
    { name: 'nobody looks at anything', design: payday({ approval: null, payout: { count: 6 }, bankLink: { pace: 'limit' } }) },
    { name: 'more than the bank accepts', design: payday({ payout: { count: 12 }, bankLink: {} }), play: alert },
    { name: 'the first settings of every part', design: payday({ payout: {}, approval: {}, bankLink: {} }) },
  ],
} satisfies Examples;
