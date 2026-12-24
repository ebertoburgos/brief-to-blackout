import type { Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { failedIn } from '../../site';
import { get, pays, publishes, readsFrom } from './kit';

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const failed = failedIn(run);
  if (readsFrom(firstDesign) === 'warehouse')
    return {
      missed: 'Every page asked the report database for a single row.',
      explanation:
        'Column storage is fast at adding up millions of rows, and slow at fetching one. Copy finished results to a place that is made for single reads: a key-value database, or a small file for each page. This is often called reverse ETL.',
      interview: 'Your dashboards are fast in the report database. Why should your app not read from it?',
    };
  if (!publishes(firstDesign) || !pays(firstDesign))
    return {
      missed: 'The results did not get to everybody who needed them.',
      explanation: 'A calculation is only useful once its result has arrived. Follow each result to its last reader: the page in the app, and the company that sends the money.',
      interview: 'Who uses the results of your pipeline, and how do they get them?',
    };
  if (get(firstDesign, 'partner', 'pace') === 'fast' || failed('refused'))
    return {
      missed: 'You called the payment company faster than it allows.',
      explanation:
        'Another company’s limit is part of your design. Stay just below it, and work out how long everything takes at that speed. Going faster gets you refused, and often blocked for a while.',
      interview: 'A partner accepts 500 calls a second, and you have 2 million. What do you plan?',
    };
  if (!score.requirements.mix || failed('halfway'))
    return {
      missed: 'Pages mixed results of today and yesterday.',
      explanation:
        'Replacing 2 million results one by one takes a while, and readers see every step of it. Write the new set next to the old one, and switch all readers at once when it is complete. Going back is then a switch as well.',
      interview: 'How do you replace a large set of data while people are reading it?',
    };
  if (failed('noAnswer') || !score.requirements.paid)
    return {
      missed: 'Some creators were paid twice.',
      explanation:
        'No answer does not mean that nothing happened. Give each payment a number, and send the same number when you try again. The other company can then see that it has done this one already.',
      interview: 'You call a payment API and the connection breaks. What is your next step?',
    };
  if (failed('nonsense'))
    return {
      missed: 'Wrong results reached every page.',
      explanation: `Code that was never checked against real numbers changed dollars into cents. Compare new results with yesterday’s before you publish, and stop when they differ too much. ${
        get(firstDesign, 'publisher', 'test') === 'compare' ? 'Your design noticed it, but somebody still has to act.' : 'Your design had no such check.'
      }`,
      interview: 'Which simple check would have stopped a hundredfold mistake?',
    };
  if (failed('corrected') || !score.requirements.speed)
    return {
      missed: 'Copying the results slowed down the pages that show them.',
      explanation: 'Work in the background should never compete with people who are waiting. Write in small groups with pauses, and slow down further when the database gets busy.',
      interview: 'You have to load millions of rows into a database that is in use. How do you do that?',
    };
  if (failed('partnerDown'))
    return {
      missed: 'You kept calling a company that was down.',
      explanation: 'When another system fails, calling it more makes it worse for both of you. Wait longer after each try, remember how far you got, and go on when it is back.',
      interview: 'How does your system behave while a partner is down, and in the minute after it comes back?',
    };
  return {
    missed: 'Nothing. You handled all three problems.',
    explanation:
      'You brought results to where they are needed, switched to them at once, and kept to somebody else’s rules. Next, the results come from a model that learns.',
    interview: 'What do you have to agree on with another company before you connect your systems?',
  };
}
