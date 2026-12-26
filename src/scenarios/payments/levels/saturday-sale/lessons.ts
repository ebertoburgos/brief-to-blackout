import { failedIn } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { finishes, later } from './kit';

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const failed = failedIn(run);
  if (!later(firstDesign))
    return {
      missed: 'Shoppers waited for work that did not need them.',
      explanation:
        'Only the yes or no of the card company matters while somebody looks at the page. Collecting the money and sending a receipt can happen a moment later, from a queue. That halves the time of each payment, and with it the number of servers that only wait.',
      interview: 'Which steps of a payment have to be done before the shopper sees “thank you”, and why?',
    };
  if (!finishes(firstDesign))
    return {
      missed: 'Payments were approved, and nobody collected the money.',
      explanation:
        'A card payment has two steps. The approval holds the money, and collecting moves it. An approval that is never collected expires after some days, and the shop has already sent the goods.',
      interview: 'Why do card companies split a payment into two steps, and which kinds of shops need that?',
    };
  if (failed('slowCards'))
    return {
      missed: 'A slow partner filled your servers with waiting.',
      explanation:
        'Your servers were not busy. They were full of payments that waited 8 seconds instead of 2, so four times as many were open. A time limit keeps the slowness of somebody else outside. If a partner keeps failing, stop calling it for a moment. This is called a circuit breaker.',
      interview: 'After a time limit, you do not know if the card company said yes. How do you find out later?',
    };
  if (failed('poison') || failed('workerStops') || !score.requirements.collected)
    return {
      missed: 'Jobs got lost, or stood in the way of all others.',
      explanation:
        'Remove a job from the queue only when it is finished, so that a worker that stops loses nothing. Limit the tries, so that one broken job cannot stop everybody. And put what fails into a queue of its own, because it is still somebody’s money.',
      interview: 'If a job is removed only at the end, it can run twice. How do you make sure that the money is collected once?',
    };
  if (failed('release'))
    return {
      missed: 'New code made every shopper wait longer.',
      explanation: 'Each second that you add to a payment also adds 100 open payments. Measure how long a payment takes before and after a release, and keep a quick way back.',
      interview: 'A payment takes twice as long as yesterday. In what order do you look for the reason?',
    };
  if (failed('serverDown'))
    return {
      missed: 'Without one server, the others were too full.',
      explanation: 'The estimate tells you how many servers you need when all of them work. Add at least one, because on a busy day one of them will fail.',
      interview: 'How much room do you keep for failures, and what does it cost per year?',
    };
  if (!score.requirements.receipt)
    return {
      missed: 'Receipts came too late.',
      explanation: 'A queue only helps if the workers are faster than the jobs that arrive. If they are a little slower, the line grows for as long as the sale lasts.',
      interview: 'The line in a queue grows by 20 jobs each second. What can you do besides adding workers?',
    };
  return {
    missed: 'Nothing. The shoes are gone, and the money is there.',
    explanation:
      'You let shoppers go as soon as they had their answer, and finished the rest behind them. You also did not let a slow partner slow you down. In the next level, shoppers want you to remember their cards.',
    interview: 'The next sale is ten times as large. Which part of your design becomes too small first?',
  };
}
