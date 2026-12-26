import { connected, has, type Design } from '../../../../engine/design';
import type { Run } from '../../../../engine/run';
import { asksOwners, BANK_LIMIT, get, isWatched, PER_MACHINE, sends } from './kit';

export function nextHint(design: Design, run: Run | null): string {
  const problem = run?.problems[0]?.kind;
  if (problem === 'newAccount') return 'Somebody has their password, and their email as well. How else can you reach the real owner?';
  if (problem === 'restart') return 'Who knows for sure which shops have been paid?';
  if (problem === 'fees') return 'Everybody gets a little too much. Should the job go on while you look for the reason?';
  if (problem === 'returned') return 'The money is back with you. What does your ledger say about it?';
  if (problem === 'refunds') return 'The shop has nothing left. Is there any money that still belongs to its owner?';
  if (problem === 'closesEarly') return 'Can every payout still make it? If not, is there another way for the rest?';
  if (problem === 'desk') return 'A payout is five times larger than usual, and so were the sales. Is that odd?';
  if (!connected(design, 'ledger', 'payout')) return 'Who works out how much each shop gets today?';
  if (!connected(design, 'scheduler', 'payout')) return 'It is payday every day. Who starts the job when you are on holiday?';
  if (!sends(design) || !connected(design, 'bankLink', 'bank')) return 'Only the bank can send money. How do your payouts get there?';
  if (!isWatched(design)) return 'Somebody changes the account of a large shop at night. Who would notice before the money is gone?';
  if (get(design, 'approval', 'hold') === 'all') return 'Four people look at 50 payouts a minute. How long do they need for 50,000?';
  if (!asksOwners(design)) return 'A bank account has changed yesterday, and payday is today. What is the hurry?';
  if (get(design, 'bankLink', 'id') === 'none' && get(design, 'payout', 'again') === 'start') return 'The job stops after 20,000 shops. What happens when you start it again?';
  const speed = get<number>(design, 'payout', 'count') * PER_MACHINE;
  if (speed > BANK_LIMIT && get(design, 'bankLink', 'pace') === 'fast') return 'Your machines prepare more than the bank accepts. What does it do with the rest?';
  if (speed < 0.7 * BANK_LIMIT) return 'Divide 50,000 payouts by what your machines can do in a minute. Is that before 16:00?';
  if (get(design, 'payout', 'reserve') === 'none') return 'Ask the client what happens when a shopper sends something back.';
  if (!has(design, 'monitoring')) return 'It is 15:00. How do you know if you will be done by 16:00?';
  return 'Your design covers what I would check. Stop the job in your mind at 14:30, and see what happens next.';
}
