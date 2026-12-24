import type { Design } from '../../../../engine/design';
import type { Run } from '../../../../engine/run';
import { get, pays, publishes, readsFrom } from './kit';

export function nextHint(design: Design, run: Run | null): string {
  const problem = run?.problems[0]?.kind;
  if (problem === 'refused') return 'They told you their limit. Does calling more often make them faster?';
  if (problem === 'noAnswer') return 'You do not know whether they paid. How could they notice that your second call is about the same payment?';
  if (problem === 'nonsense') return 'Yesterday’s results were right. Can pages show those while you look for the mistake?';
  if (problem === 'corrected') return 'Pages and your copy want the same database at the same time. Which of the two can wait?';
  if (problem === 'halfway') return 'Pages see each result as soon as it is written. What if they only saw a finished set?';
  if (problem === 'partnerDown') return 'They are down. What do they need least right now?';
  if (readsFrom(design) === 'warehouse') return 'Each page needs a single row, 600 times a second. Is your report database made for that?';
  if (!publishes(design)) return 'Pages have a new place to read from. How do the results get there each morning?';
  if (!pays(design)) return 'The results are in the app. Who tells the payment company?';
  if (get(design, 'partner', 'pace') === 'fast') return 'Look at your estimate. How many calls does the payment company accept each second?';
  if (get(design, 'publisher', 'change') === 'place') return 'Copying takes a while. What does a page show when only half of it is done?';
  if (get(design, 'partner', 'id') === 'none') return 'You send a payment and hear nothing. What do you do, and what if they did receive it?';
  if (get(design, 'publisher', 'pace') === 'all' && readsFrom(design) === 'results') return 'Two million writes arrive at once. What do pages notice of that?';
  if (get(design, 'publisher', 'test') === 'none') return 'What if the results themselves are wrong today? Who notices before the creators do?';
  if (get(design, 'partner', 'retry') === 'again') return 'The payment company is down for twenty minutes. How often do you call it?';
  return 'Your system ends where another one begins. What can you not control there?';
}
