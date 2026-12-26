import { SERVER_REQUESTS } from '../../../../components/server-group';
import { connected, has, type Design } from '../../../../engine/design';
import type { Run } from '../../../../engine/run';
import { canWait, get, isFrozen, readyFor, RUSH, sheds, shedsExtras, usesFirst, usesSecond } from './kit';

export function nextHint(design: Design, run: Run | null): string {
  const problem = run?.problems[0]?.kind;
  if (problem === 'midnight') return 'New servers need time that you do not have. What else is running, that nobody needs at midnight?';
  if (problem === 'companyDown') return 'Some payments were sent, and never answered. Do you know which of them were taken?';
  if (problem === 'hotShop') return 'The ledger has time, and one account has a queue. What did you do with your own fee account?';
  if (problem === 'robots') return 'They change the shop each time. What do they use more than once?';
  if (problem === 'release') return 'Who needs snow at midnight? And how do you get rid of it quickly?';
  if (problem === 'asking') return 'Does an answer that is ten seconds old help a shop less than no answer?';
  if (problem === 'retries') return 'They all come back at the same moment. What if each of them waited a little differently?';
  if (problem === 'queueStops') return 'When may a queue forget a payment?';
  if (!connected(design, 'app', 'ledger')) return 'Money moves 4,000 times a second. Where do you write that down?';
  if (!usesFirst(design) && !usesSecond(design)) return 'Only a card company can move the money. Which one do you call?';
  if (!usesSecond(design) || !usesFirst(design)) return 'One company accepts 2,500 payments a second at most. How many arrive at midnight?';
  if (get(design, 'app', 'scale') === 'auto') return 'Automatic scaling notices the crowd when it is there, and then servers need 45 seconds. How long is the rush?';
  if (readyFor(design) * SERVER_REQUESTS < RUSH && !shedsExtras(design)) return 'Compare your servers with 32,000 requests per second. If they are not enough, what could they leave out?';
  if (sheds(design) && !shedsExtras(design)) return 'Your load shedder refuses by chance. What if it hits a refund?';
  if (get(design, 'app', 'switch') === 'resend') return 'The first company is gone, with thousands of open payments. What if it had already taken the money for some of them?';
  if (!canWait(design)) return 'Look at your estimate. Where do 1.2 million payments wait?';
  if (get(design, 'ledger', 'busy') === 'one') return 'Half of all payments go to one shop. Which account do they all change?';
  if (get(design, 'queue', 'remove') === 'taken') return 'A payment leaves the queue, and the connection breaks. Who still knows about it?';
  if (!isFrozen(design)) return 'Ask the client what will change tonight. Do you want that?';
  if (!has(design, 'monitoring')) return 'It is dark, and you have no lights. How will you see what happens at midnight?';
  return 'Your design covers what I would check. Go through the night once in your mind, with one part missing each time.';
}
