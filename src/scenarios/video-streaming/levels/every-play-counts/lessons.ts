import type { Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { failedIn } from '../../site';
import { countsIn, readers } from './kit';

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const failed = failedIn(run);
  if (countsIn(firstDesign) === undefined)
    return {
      missed: 'Every single event went straight to a database.',
      explanation:
        'No database for accounts can take 50,000 writes a second. Let a stream take the events in, count them per minute, and store only the counts. That turns millions of writes into a few thousand.',
      interview: 'Where do you put events that arrive faster than your database can write?',
    };
  if (readers(firstDesign) < 10)
    return {
      missed: 'Events arrived faster than your machines could count them.',
      explanation:
        'A stream is divided into partitions, and each is read by one machine at a time. So the smaller of the two numbers decides how fast you are. Choose more partitions than you need today, because adding them later moves events around.',
      interview: 'You double the machines of your processor and nothing gets faster. Why?',
    };
  if (countsIn(firstDesign) === 'database' || !score.requirements.speed)
    return {
      missed: 'The counts went to a database that is not made for them.',
      explanation:
        'Plays per minute are written all the time and read as a line over time. Time series databases store them in exactly that order. Keep them away from accounts, so a busy chart never stops somebody from signing in.',
      interview: 'What makes data over time different from other records?',
    };
  if (!score.requirements.recount)
    return {
      missed: 'Last week’s counts could not be made again.',
      explanation:
        'Counts are the result of code, and code has mistakes. If you keep the events themselves for a while, you can correct the code and count again. Once the events are gone, a wrong number stays wrong.',
      interview: 'You find a counting mistake that is five days old. How do you repair the numbers?',
    };
  if (failed('hotVideo'))
    return {
      missed: 'One partition got most of the events.',
      explanation:
        'Dividing by video puts all plays of a popular one in the same place. Divide by something that is spread evenly, such as the viewer, count each part, and add the parts up at the end.',
      interview: 'What makes a good key to divide a stream by, and what do you lose when you change it?',
    };
  if (failed('slowCode') || failed('stopped'))
    return {
      missed: 'The processor fell behind, and stayed behind.',
      explanation:
        'Watch the delay of whoever reads a stream, because the stream itself never complains. A careless change that costs a fraction of a millisecond per event is a disaster at 50,000 events a second.',
      interview: 'Which one number tells you that a streaming pipeline is in trouble?',
    };
  if (failed('late'))
    return {
      missed: 'Late events were counted in the wrong minute.',
      explanation:
        'Every event has the time it happened and the time it arrived. Count by the first one, and accept that a number can still change for a while. Decide how long you wait before you call it final.',
      interview: 'When is the count for yesterday finished?',
    };
  if (failed('restart'))
    return {
      missed: 'Some events were counted twice after a restart.',
      explanation:
        'A machine that restarts continues from the last place it saved. If its counts were saved at another moment, some events count twice or not at all. Save both together, in one step.',
      interview: 'What does “exactly once” mean in a streaming system, and what does it cost?',
    };
  if (failed('perViewer'))
    return {
      missed: 'Millions of new series slowed down the counts database.',
      explanation:
        'A time series database keeps one line for each combination of labels. Labels with few values are fine. A viewer’s name as a label makes a line for every person.',
      interview: 'Which labels would you never put on a metric?',
    };
  return {
    missed: 'Nothing. You handled all three problems.',
    explanation:
      'You took events in first, counted them by the time they happened, and kept them so you can count again. Live numbers may be a little off. The next level is about money, where they may not.',
    interview: 'Which numbers have to be live, and which can wait until tomorrow?',
  };
}
