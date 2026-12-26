import type { Design } from '../../../../engine/design';
import type { Run } from '../../../../engine/run';
import { get, paysBy, remembers } from './kit';

export function nextHint(design: Design, run: Run | null): string {
  const problem = run?.problems[0]?.kind;
  if (problem === 'bankDown') return 'The ride is over, and only the payment is missing. Does the rider have to wait in the taxi for that?';
  if (problem === 'silentDriver') return 'Nobody answers. How long would you wait before you ask somebody else?';
  if (problem === 'release') return 'Something changed just before this started. What is the fastest way back?';
  if (problem === 'doubleTap') return 'Two taps arrive. How could your servers know that they mean the same trip?';
  if (problem === 'restart') return 'Your server forgot everything. Who else knows about this trip?';
  if (problem === 'halfway') return 'Three steps are done, and the fourth will never happen. What has to happen to the first three?';
  if (!paysBy(design)) return 'The trip is over. Who tells the payment company?';
  if (!remembers(design)) return 'A trip takes twenty minutes. Where is it written down, if the server restarts after ten?';
  if (paysBy(design) === 'servers') return 'The payment company takes a minute to answer. What do your servers do during that minute?';
  if (get(design, 'app', 'offer') === 'wait') return 'The driver’s phone is in the car, and the driver is not. What does the rider see?';
  if (get(design, 'partner', 'id') === 'none') return 'A call to the payment company gets no answer. Was the card charged? What if you try again?';
  if (get(design, 'queue', 'remove') === 'taken') return 'A payment leaves the queue, and then its machine stops. Who still knows about it?';
  if (get(design, 'app', 'taps') === 'each') return 'It rains, nothing happens, and the rider taps again. How many taxis come?';
  return 'Go through the eight steps. After each one, ask what happens if everything stops right there.';
}
