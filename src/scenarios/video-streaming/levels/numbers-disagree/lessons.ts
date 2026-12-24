import type { Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { failedIn } from '../../site';
import { comparesTotals, holdsBack } from './kit';

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const failed = failedIn(run);
  if (!score.requirements.correct || failed('repeats'))
    return {
      missed: 'You paid for plays that never happened.',
      explanation:
        'Phones send an event again when they get no answer, so some always come twice. Give each event its own number when it is made, and keep only the first of each number. Comparing by content also removes real plays.',
      interview: 'How do you remove repeated events without removing two that only look alike?',
    };
  if (!score.requirements.ready)
    return {
      missed: 'The report was right, but too late.',
      explanation: 'Every check costs time, and finding repeats among 2 billion events costs a lot of it. Measure how long the job takes after each step that you add, and plan machines for that.',
      interview: 'What would you do if removing repeated events took longer than the whole night?',
    };
  if (!score.requirements.agree || failed('twoDays'))
    return {
      missed: 'The live counts and the report followed different rules.',
      explanation:
        'Two systems that count the same thing only agree if they use the same rules: which day a play belongs to, what counts as a play, and what happens to repeats. Write these rules down once, and use them in both.',
      interview: 'Two dashboards show different numbers for the same day. How do you find out why?',
    };
  if (!score.requirements.trace || failed('sixMonths'))
    return {
      missed: 'You could not show where a number came from.',
      explanation:
        'Keep the original events and never change them. Put corrections next to them, as a new step. Then you can follow each payout back to its plays, and calculate everything again when a rule changes.',
      interview: 'A creator disputes a payout from four months ago. What do you need to answer them?',
    };
  if (failed('renamed'))
    return {
      missed: 'Another team changed the events, and your report broke.',
      explanation:
        'The people who send data rarely know who reads it. A schema registry holds the agreement between them, and refuses a version that breaks it. That matters even more when AI assistants change names that look untidy, because each change looks harmless.',
      interview: 'Who may change the format of an event, and how do they know what will break?',
    };
  if (failed('missing') || failed('robots'))
    return {
      missed: 'A wrong report went out, and nothing had failed.',
      explanation: `The most dangerous mistakes in data are silent. Compare each result with other days and with a second source, and hold it back when it looks strange. ${
        comparesTotals(firstDesign) && holdsBack(firstDesign) ? 'Your design did that, but somebody still has to look in time.' : 'Your design did not do that yet.'
      }`,
      interview: 'A job says “success”. Which three checks would you do before you believe it?',
    };
  return {
    missed: 'Nothing. You handled all three problems.',
    explanation:
      'You gave each event a number, used the same rules everywhere, kept the originals, and checked results before anybody used them. The numbers are right now. In the next level, they have to go to where people need them.',
    interview: 'How would you prove to somebody outside your company that your numbers are right?',
  };
}
