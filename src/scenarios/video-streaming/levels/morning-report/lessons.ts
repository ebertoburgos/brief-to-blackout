import type { Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { failedIn } from '../../site';
import { get, gigabytes, isScheduled, reportIn } from './kit';

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const failed = failedIn(run);
  if (reportIn(firstDesign) === undefined || !isScheduled(firstDesign))
    return {
      missed: 'There was no report, because nothing made it.',
      explanation:
        'A batch pipeline has four parts: a cheap place for all raw data, a job that many machines do together, a database for the results, and something that starts the job every night. Without the last one, it works only as long as somebody remembers.',
      interview: 'Which parts does a nightly report need, and what does each one do?',
    };
  if (gigabytes(firstDesign) >= 200)
    return {
      missed: 'Your job read far more than it needed.',
      explanation:
        'The cheapest work is the work you skip. With a folder for each day, the job opens only yesterday. With files stored by column, it reads 2 columns instead of 20. That is ten times less, before you add a single machine.',
      interview: 'A nightly job has become too slow. What do you look at before you add machines?',
    };
  if (reportIn(firstDesign) === 'database' || get(firstDesign, 'warehouse', 'type') !== 'columnar')
    return {
      missed: 'The report opened slowly, in a database that is made for something else.',
      explanation:
        'Accounts need one whole row at a time. Reports need a few columns of very many rows. Column storage keeps each column together, so adding one up reads nothing else. Do not confuse it with a wide-column database, which is made for fast writes.',
      interview: 'What is the difference between column storage and a wide-column database?',
    };
  if (!score.requirements.twice)
    return {
      missed: 'Running the job twice would pay everybody twice.',
      explanation:
        'Jobs fail and are started again, so a second run must give the same result as the first. Replace everything of that day instead of adding to it. This is called idempotent, and it lets you repair any day by simply running it again.',
      interview: 'Your nightly job failed at 70%. What do you do, and how do you know that it is safe?',
    };
  if (failed('largeCreator'))
    return {
      missed: 'One machine had most of the work, and all others waited for it.',
      explanation:
        'A job is as slow as its slowest machine. If you divide by creator, a very large creator ends up on one machine. This is called skew. Split the largest ones into parts, add up each part, and combine them at the end.',
      interview: 'A job is 99% done, and stays there for an hour. What is going on?',
    };
  if (failed('lateInput'))
    return {
      missed: 'The job started before all events were there.',
      explanation:
        'A clock knows the time, but not whether the data is complete. Let the job start when its input is ready, and warn somebody when that takes too long.',
      interview: 'Would you start a job by time or by data? What can go wrong with each?',
    };
  if (failed('oneByOne'))
    return {
      missed: 'Millions of small writes stopped the report database.',
      explanation:
        'Column storage has to touch every column for each row, so single writes are slow and large deliveries are fast. AI-written code often does one thing at a time, because that is what small examples look like. Try new code with a real amount of data.',
      interview: 'How would you load 40 million rows into a column-storage database?',
    };
  if (failed('memory'))
    return {
      missed: 'The machines did not have enough memory to regroup the data.',
      explanation:
        'To add up per creator, rows that belong together must meet on one machine. This exchange is called a shuffle, and it is the most expensive step of most jobs. Smaller parts need less memory at a time.',
      interview: 'Which operations in a distributed job make machines exchange data, and how can you avoid them?',
    };
  if (failed('again') || !score.requirements.ready)
    return {
      missed: 'The report was not ready at six.',
      explanation:
        'Plan backwards from the deadline, and leave room to run the job a second time. If one run takes three hours, it has to start before midnight to survive one failure.',
      interview: 'How much spare time do you plan for a job with a deadline, and why?',
    };
  return {
    missed: 'Nothing. You handled all three problems.',
    explanation:
      'You read only what you needed, divided the work evenly, and made it safe to run twice. Creators now have two numbers: the live count and this report. In the next level, they notice that those are not the same.',
    interview: 'When is one large job at night better than counting all day long?',
  };
}
