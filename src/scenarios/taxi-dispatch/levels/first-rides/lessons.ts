import type { Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { dispatch } from '../../kit';

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const outcome = (kind: string) => run.moments.find((moment) => moment.kind === kind)?.outcome;
  const { positions, forgetAfter } = dispatch(firstDesign);

  if (positions === 'database')
    return {
      missed: 'The database was busy with positions that were out of date seconds later.',
      explanation:
        'Positions change all the time, and only the newest one matters. A location index keeps them in memory, sorted by place. The database is then free for rides and payments, which must never be lost.',
      interview: 'Which of your data must survive a restart, and which comes back by itself in 4 seconds?',
    };
  if (!score.requirements.once || outcome('concert') !== 'handled')
    return {
      missed: 'Two riders got the same driver.',
      explanation:
        'Checking first and saving later leaves a gap, and a second request can slip into it. This is called a race condition. Check and book in one step, so the second rider is told to look for another driver.',
      interview: 'Two requests arrive in the same millisecond. Show me exactly why only one of them wins.',
    };
  if (!score.requirements.fresh || outcome('tunnel') !== 'handled')
    return {
      missed: 'You trusted positions that were long out of date.',
      explanation:
        'A silent phone looks just like a driver who stands still. Give each position a time after which it is forgotten. This is often called a time to live.',
      interview: 'How does your system tell a parked driver from one whose phone has died?',
    };
  if (forgetAfter === 10)
    return {
      missed: 'You forgot drivers who were still there.',
      explanation:
        'Phones miss an update now and then. A limit that is close to the usual 4 seconds treats every small gap as a driver who left. Leave room for a few missed updates.',
      interview: 'How did you choose that time limit? What goes wrong if it is half as long, or twice as long?',
    };
  if (outcome('rain') !== 'handled')
    return {
      missed: 'Position updates left no room for the rush.',
      explanation:
        'Most of the server’s work was positions, not rides. Under pressure, give up the least important work first. Fewer updates make the map a little less smooth, but every rider still gets a taxi.',
      interview: 'Your system is overloaded. What do you stop doing first, and who notices?',
    };
  return {
    missed: 'Nothing. You handled all three problems.',
    explanation:
      'Positions live in memory and are forgotten when they get old, and each driver is booked in a single step. There is still one server and one city.',
    interview: 'You open in 50 cities next month. What do you split, and by what?',
  };
}
