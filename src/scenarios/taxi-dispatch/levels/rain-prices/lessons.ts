import { failedIn } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { get, pricesIn } from './kit';

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const failed = failedIn(run);
  const place = pricesIn(firstDesign);
  if (!place)
    return {
      missed: 'Nobody counted riders and drivers, so the price never followed.',
      explanation:
        'A price for each area needs numbers from the last minutes, all the time. Put requests and positions on an event stream, and let a stream processor count them for each area while they arrive.',
      interview: 'Why is a job that runs every night the wrong tool here?',
    };
  if (get(firstDesign, 'stream', 'key') === 'city')
    return {
      missed: 'All events of the largest city went to one machine.',
      explanation:
        'Events with the same key go to the same partition, and one machine reads it. Choose a key that is small enough to spread, and still keeps together what has to be counted together. Here, that is the area.',
      interview: 'Why could you not simply spread the events at random?',
    };
  if (place === 'database')
    return {
      missed: 'Your database was busy with prices that nobody needed ten seconds later.',
      explanation: 'Only the newest price of an area matters, and it can be worked out again. Keep it in memory. Save in the database what you must be able to prove later: the price that a rider agreed to.',
      interview: 'The price store is empty after a restart. How long does that last, and what do riders see?',
    };
  if (!score.requirements.seen)
    return {
      missed: 'Riders paid another price than the one they saw.',
      explanation:
        'A price that keeps moving has to stand still at one moment: when somebody says yes. Save that price with the ride, and charge it. Otherwise nobody can trust the number on the screen.',
      interview: 'A rider looks at a price for five minutes, and then says yes. Which price is it?',
    };
  if (!score.requirements.calm || failed('swing'))
    return {
      missed: 'Prices jumped, and drivers raced after them.',
      explanation:
        'Your price changes what it measures. That is a feedback loop, and it swings when it reacts too fast. Count over a few minutes, and let the price move in small steps.',
      interview: 'How would you find out if your prices calm the street, or stir it up?',
    };
  if (!score.requirements.fresh || failed('burst'))
    return {
      missed: 'Your prices fell behind when it mattered most.',
      explanation:
        'Rain brings the demand and the data at the same time. Leave room for twice as much, and remember that each partition is read by one machine. To know how full an area is, half of the positions are enough.',
      interview: 'Which numbers in your system may be rough, so that they can be fast?',
    };
  if (failed('disaster'))
    return {
      missed: 'Your formula asked for five times the price during a fire.',
      explanation:
        'It did exactly what it was made for. An automatic decision about people needs a limit that it cannot cross, and a person who can stop it within a minute.',
      interview: 'Which decisions in your system would you never leave to a formula alone?',
    };
  if (failed('stopped'))
    return {
      missed: 'The calculator stopped, and old prices stayed on the screen.',
      explanation:
        'One event that nobody expected can stop every machine that reads it. Set such events aside and go on. And decide what is shown when no news arrives: here, the normal price is safer than an old one.',
      interview: 'How can a rider, or you, tell a price that is steady from a price that is stuck?',
    };
  if (failed('trick'))
    return {
      missed: 'Drivers found out how to raise the price.',
      explanation: 'When people earn from a number, they learn how it is made. Look for groups that act together, and do not react to a change that comes too suddenly to be real.',
      interview: 'Who gains if your numbers are wrong, and how would they do it?',
    };
  if (failed('release'))
    return {
      missed: 'A careless release multiplied prices by ten.',
      explanation: 'Check results before you use them: a price above three times normal can never be right, whatever code made it. Such a check takes one line, and stops every mistake of this kind.',
      interview: 'Which results of your system are impossible, and who notices them?',
    };
  return {
    missed: 'Nothing. You handled all four problems.',
    explanation: 'Prices follow the street, move gently, and stop at a limit that people chose. All this money now has to reach the drivers. That is the next level.',
    interview: 'How would you test a new formula without using it on real riders?',
  };
}
