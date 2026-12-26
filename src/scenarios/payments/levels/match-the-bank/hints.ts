import { connected, has, type Design } from '../../../../engine/design';
import type { Run } from '../../../../engine/run';
import { checked, get, holds, works } from './kit';

export function nextHint(design: Design, run: Run | null): string {
  const problem = run?.problems[0]?.kind;
  if (problem === 'lateFile') return 'Your job began because of a clock. What was it really waiting for?';
  if (problem === 'hundred') return 'Nothing matches, and everything is wrong by the same factor. What has changed?';
  if (problem === 'twice') return 'Two files say the same thing. How could your storage know that they are the same day?';
  if (problem === 'dropped') return 'What should a job do with a line that it cannot read, besides forgetting it?';
  if (problem === 'largeShop') return 'Nineteen machines are waiting for one. How did the work get divided?';
  if (problem === 'corrected') return 'Most of the lines are the same as before. Which ones are not?';
  if (!connected(design, 'bank', 'storage')) return 'The file arrives, and nobody is there yet. Where can it wait?';
  if (!connected(design, 'storage', 'job') || !connected(design, 'books', 'job')) return 'To compare two things, somebody has to read both of them. Who?';
  if (!connected(design, 'scheduler', 'job')) return 'It is 06:00, and nobody is in the office. Who starts the job?';
  if (!works(design)) return 'The job is done. How does the finance team hear about it?';
  if (get(design, 'job', 'match') === 'single') return 'Ask the client what one line of the bank stands for. Is it one payment?';
  if (get(design, 'job', 'open') === 'error') return 'A shopper paid at 23:59. In whose file is that payment, today’s or tomorrow’s?';
  if (get(design, 'job', 'compare') === 'bank') return 'You look for every line of the bank in your books. Which kind of mistake can you never find that way?';
  if (get(design, 'scheduler', 'start') === 'clock') return 'The file is there before 05:50, nearly always. And what if it is not?';
  if (get<number>(design, 'job', 'count') < 10) return 'Ten machines need about 80 minutes. How long do yours need?';
  if (get(design, 'storage', 'again') === 'add') return 'What if the same file arrives a second time?';
  if (!has(design, 'quality') || !checked(design) || !holds(design)) return 'The result is there, and it is nonsense. Who notices, before the finance team does?';
  if (!has(design, 'monitoring')) return 'It is 07:00. How do you know if the report will be ready in time?';
  return 'Your design covers what I would check. Take one payment of 23:59, and follow it through both files.';
}
