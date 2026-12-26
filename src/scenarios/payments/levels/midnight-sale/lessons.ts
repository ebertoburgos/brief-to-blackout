import { failedIn } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { canWait, get, usesFirst, usesSecond } from './kit';

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const failed = failedIn(run);
  if (!usesSecond(firstDesign) || !usesFirst(firstDesign))
    return {
      missed: 'You depended on one card company.',
      explanation:
        'However good your own system is, it cannot be better than the only partner behind it. A second one gives you room on a normal day, and a way out on a bad one. It has to be in use all the time, because a way out that nobody has tried is not one.',
      interview: 'How do you divide payments between two companies when both of them work?',
    };
  if (failed('companyDown') && get(firstDesign, 'app', 'switch') === 'resend')
    return {
      missed: 'You sent open payments to the second company as well.',
      explanation:
        'No answer is not a no. You learned that with your first payment, and it is still true for a thousand at a time. New payments can go to the second company at once. The open ones belong to the first, until it has told you what became of them.',
      interview: 'The first company comes back after an hour. What do you do with the payments that it had taken?',
    };
  if (!canWait(firstDesign))
    return {
      missed: 'Payments without a place were refused.',
      explanation:
        'A shopper who hears “no” is gone. If you take the order and collect the money a few minutes later, nearly all of them will never notice. A few of these payments will fail, and that costs far less than refusing half of the night.',
      interview: 'For which kinds of goods would you never let a payment wait?',
    };
  if (failed('midnight') || !score.requirements.speed)
    return {
      missed: 'Your servers were not ready at midnight.',
      explanation:
        'Automatic scaling helps against a crowd that grows. This one arrives in a second, and you knew the time weeks ago. Start the servers before it, or decide what you switch off, and best of all, do both.',
      interview: 'Which parts of a payment company can be off for an hour, and who has to agree to that beforehand?',
    };
  if (failed('hotShop') || !score.requirements.refunds)
    return {
      missed: 'Shops could not work with their money.',
      explanation:
        'Half of all payments changed the same account, and everybody waited for it. Split a busy account, or collect its lines. And if you have to refuse something, choose it yourself: a report can wait until one o’clock, and a refund cannot.',
      interview: 'How would you notice that an account is getting busy, before it holds everybody up?',
    };
  if (failed('release'))
    return {
      missed: 'Somebody changed the system at the worst moment.',
      explanation: 'Most failures begin with a change. Before a night like this, nothing is released any more, however small and lovely it is. The snow would have been just as nice a week later.',
      interview: 'An important security fix arrives an hour before midnight. Do you release it?',
    };
  if (failed('robots'))
    return {
      missed: 'Thieves tested cards in the middle of the crowd.',
      explanation: 'An attacker likes a busy night, because nobody looks. A limit per shop does not see somebody who uses a thousand shops. Count per card, per address and per device as well, over all shops together.',
      interview: 'Which attacks would you expect on the busiest night of the year, and why on that night?',
    };
  return {
    missed: 'Nothing. It is one o’clock, and everybody has paid once.',
    explanation:
      'You began with one payment, and with the question what happens if nobody answers. Tonight it was four thousand a second, and the question was the same. You have built a company that people trust with their money. Good night.',
    interview: 'Tell the story of this night in five minutes: what you expected, what happened, and what you would change.',
  };
}
