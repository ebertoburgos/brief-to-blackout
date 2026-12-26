import { failedIn } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { canCombine, get, onlyAdds, usesCache } from './kit';

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const failed = failedIn(run);
  if (!canCombine(firstDesign))
    return {
      missed: 'Your ledger could not write several lines as one step.',
      explanation:
        'Three lines that belong together must appear together, or not at all. This is called a transaction. Relational databases are built for it, and most document databases can do it. Many databases that write very fast give it up, and then somebody has to look for the halves.',
      interview: 'Which other changes in a payment company have to happen together, or not at all?',
    };
  if (get(firstDesign, 'ledger', 'busy') === 'one' || (!score.requirements.balance && !usesCache(firstDesign)))
    return {
      missed: 'Every payment waited for the same account.',
      explanation:
        'Millions of accounts can change at the same time, as long as they are different. Your own fee account is part of every payment, so all of them stand in line for it. Split it into parts that you add up later, or collect the fees of a second and write one line.',
      interview: 'If an account is split into ten parts, how do you find its balance, and what becomes harder?',
    };
  if (!score.requirements.balance)
    return {
      missed: 'Shops saw old balances.',
      explanation: 'A cache that keeps answers for a minute is up to a minute behind. Change or remove an answer as soon as a new line makes it wrong, and it can be fast and right.',
      interview: 'For which pages of a bank would an answer from a minute ago be fine?',
    };
  if (failed('doubleOut') || !score.requirements.enough)
    return {
      missed: 'The same money was taken out more than once.',
      explanation:
        'A page may be a second old, and nobody minds. A decision about money may not. Check the balance in the ledger, in the same step that writes the payout, so the second request has to wait and then sees the new balance.',
      interview: 'Why is it not enough to read the balance from the ledger first, and to write the payout right after that?',
    };
  if (!onlyAdds(firstDesign))
    return {
      missed: 'You could not say what a balance was in the past.',
      explanation:
        'A balance that is overwritten has no memory. If the ledger only adds lines, any balance of any day is a sum, and every change has a reason. Mistakes are corrected with another line, never with an eraser. Accountants have done it this way for 500 years.',
      interview: 'After five years, a shop has ten million lines. How do you show its balance quickly?',
    };
  if (failed('script'))
    return {
      missed: 'A script changed your books for too long.',
      explanation: 'No code should be able to change an old line, however helpful it wants to be. Give scripts the right to add, and nothing else, and test them on a copy.',
      interview: 'Who in the company should be able to change the ledger, and how do you find out who did?',
    };
  if (failed('halfWritten') || !score.requirements.explained)
    return {
      missed: 'Payments were in the book only in part.',
      explanation: 'Servers stop at the worst moment, and that is between two lines. Write all lines of a payment in one transaction. After a failure, there are three lines or none, and none can be tried again.',
      interview: 'The ledger is one system, and the card company is another. How do you keep the two together?',
    };
  return {
    missed: 'Nothing. Every cent has an owner.',
    explanation:
      'You built a ledger the way that accountants would: only new lines, all parts of a payment together, and no single account in everybody’s way. In the next level, the shops want to hear about each payment as well.',
    interview: 'Your ledger is full at 1,800 lines per second. How would you divide it over several databases, and what becomes difficult?',
  };
}
