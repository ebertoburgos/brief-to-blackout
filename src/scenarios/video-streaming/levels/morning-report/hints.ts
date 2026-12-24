import { connected, type Design } from '../../../../engine/design';
import type { Run } from '../../../../engine/run';
import { get, gigabytes, isScheduled, reportIn } from './kit';

export function nextHint(design: Design, run: Run | null): string {
  const problem = run?.problems[0]?.kind;
  if (problem === 'lateInput') return 'The job starts at a fixed time. Does it know whether all events are there?';
  if (problem === 'largeCreator') return 'More machines will not help the one that is busy. How is the work divided?';
  if (problem === 'again') return 'The job has to run again. What happens to the results that it wrote the first time?';
  if (problem === 'oneByOne') return 'Column storage likes a few large deliveries. What is it getting now?';
  if (problem === 'everything') return 'Which columns and which days does that dashboard really need?';
  if (problem === 'memory') return 'Each machine must hold its part in memory. Can you make the machines larger, or the parts smaller?';
  if (!connected(design, 'stream', 'lake')) return 'A stream is good for what happens now. Where do you put a whole day of events, so many machines can read it?';
  if (reportIn(design) === undefined) return 'The events are in files. Who adds them up, and where does the result go?';
  if (!isScheduled(design)) return 'It is midnight and everybody is asleep. Who starts the job?';
  if (gigabytes(design) > 200) return 'The job reads every file it can find. How could it know which ones belong to yesterday?';
  if (gigabytes(design) === 200) return 'The report uses 2 of 20 columns. How much of each file does the job read now?';
  if (reportIn(design) === 'database') return 'That database is busy with viewers. Should finance add up a month of rows in it?';
  if (get(design, 'warehouse', 'type') !== 'columnar') return 'The report adds up two columns over many rows. Which type of database only reads those two?';
  if (gigabytes(design) / get<number>(design, 'job', 'count') > 4) return 'Divide the gigabytes by your machines. How many hours is that, and how many do you have?';
  if (get(design, 'job', 'write') === 'add') return 'A job fails halfway and starts again. How often is each creator paid?';
  if (get(design, 'scheduler', 'start') === 'clock') return 'The job starts at half past twelve. What if the last events arrive at one?';
  if (get(design, 'job', 'key') === 'creator') return 'Each machine gets a number of creators. Are all creators equally large?';
  return 'Go through the night step by step. What could be late, uneven, or done twice?';
}
