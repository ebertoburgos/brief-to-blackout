import type { Design } from '../../../../engine/design';
import type { Run } from '../../../../engine/run';
import { calculates, checked, EXACT, get, holds, pays } from './kit';

export function nextHint(design: Design, run: Run | null): string {
  const problem = run?.problems[0]?.kind;
  if (problem === 'winter') return 'Two rides both began at 02:30, an hour apart. Is there a clock that shows them as different?';
  if (problem === 'release') return 'Can you write a third as a decimal number? A computer has the same trouble with ten cents.';
  if (problem === 'refund') return 'The old line was true when you wrote it. How do bookkeepers correct something?';
  if (problem === 'noAnswer') return 'Was this driver paid or not? Who knows for sure?';
  if (problem === 'rerun') return 'The first half is in the book already. What happens when the job writes it again?';
  if (problem === 'largeCompany') return 'Drivers are paid one by one. Why does the work have to be divided by company?';
  if (!calculates(design)) return '1.5 million rides have to be added up once a night. What does that, and what tells it to start?';
  if (!pays(design)) return 'You know what each driver earned. How does the money get to them?';
  if (get(design, 'scheduler', 'start') === 'clock') return 'It is 00:30 here. Is the day over in São Paulo?';
  if (get(design, 'job', 'cents') === 'each') return 'Look at your estimate again. How often do you round?';
  if (get(design, 'job', 'key') === 'company') return 'One company has 3 in 10 of all rides. How much work does its machine get?';
  if (get(design, 'partner', 'pace') === 'fast') return 'The payment company refuses calls that come too fast. What does that do to your night?';
  if (!EXACT.includes(get(design, 'ledger', 'type'))) return 'Two lines belong together: earned, and paid. What if only one of them is saved?';
  if (get(design, 'ledger', 'entries') === 'change') return 'A driver asks why last week changed. What does your ledger still know about it?';
  if (!checked(design)) return 'Riders paid you a certain sum. Who compares it with what you are about to pay out?';
  if (!holds(design)) return 'Your check finds a mistake at three in the morning. Who reads the warning, and what happens until then?';
  if (get(design, 'partner', 'id') === 'none') return 'A payment gets no answer, and is sent again. How does the payment company know that it is the same one?';
  if (get(design, 'job', 'write') === 'add') return 'What is in your ledger after the same job has run twice?';
  return 'Everything adds up on a normal night. How many hours does a night have?';
}
