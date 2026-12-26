import { failedIn } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { get } from './kit';

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const failed = failedIn(run);
  if (get(firstDesign, 'job', 'match') === 'single')
    return {
      missed: 'You looked for one bank line per payment.',
      explanation:
        'A bank sends one sum for thousands of payments, and takes its costs off first. Compare that sum with the total of the group, and write the costs as a line of their own. Then a difference of $30 is a fee, and not a mystery.',
      interview: 'A group of 5,000 payments is $12 short. How do you find the one that is missing?',
    };
  if (get(firstDesign, 'job', 'open') === 'error')
    return {
      missed: 'You treated money that was on its way as a mistake.',
      explanation:
        'Two companies never end their day at the same moment. A payment of 23:59 is in your books today and in the file of the bank tomorrow. Put it on a list, and it finds its partner in the next file. Only what stays on the list for days needs a person.',
      interview: 'After how many days on that list would you ask a person to look, and why not after one?',
    };
  if (failed('lateFile') || !score.requirements.ready)
    return {
      missed: 'The report was not ready in time.',
      explanation:
        'A job that starts by the clock hopes that its data is there. Let the data start the job. Then a late file costs you only the time that it was late, and you need enough machines to make up for that.',
      interview: 'The file does not come at all today. What does the finance team get at 09:00?',
    };
  if (failed('hundred'))
    return {
      missed: 'A changed column made every amount wrong.',
      explanation:
        'Others change their files without telling you. Before you compare 8 million lines, compare the two totals. If they are far apart, something is wrong with the file, and nobody should see the result until a person has looked.',
      interview: 'How far apart may two totals be before you stop? Which days of the year would trigger that by accident?',
    };
  if (failed('dropped'))
    return {
      missed: 'Lines disappeared, and the job did not say so.',
      explanation: 'Code that skips what it does not understand looks robust, and hides the most interesting lines. Count what comes in, what is matched, and what is set aside. The three have to add up.',
      interview: 'Which three numbers would you print at the end of every job that handles money?',
    };
  if (failed('twice'))
    return {
      missed: 'The same file counted two times.',
      explanation: 'Everything that is sent can be sent again. Remember which day a file is for, and let the newer one replace the older one. Then it does not matter how often it arrives.',
      interview: 'The second file is for the same day, and it is different. Which one do you believe?',
    };
  if (!score.requirements.both)
    return {
      missed: 'You only looked in one direction.',
      explanation: 'If you look for each line of the bank in your books, you find money that you did not expect. You never find money that you expected and did not get. Look from both sides.',
      interview: 'Which of the two directions finds a thief inside your own company?',
    };
  return {
    missed: 'Nothing. The books and the bank agree, and you can prove it.',
    explanation:
      'You did not trust the clock, the file or your own job, and checked all three. That is what matching is for: two independent records of the same money. In the next level, that money leaves.',
    interview: 'Which parts of your system could be wrong in a way that this report would never show?',
  };
}
