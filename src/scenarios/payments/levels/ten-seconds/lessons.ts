import { failedIn } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { get, homeOf, isExact, screens } from './kit';

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const failed = failedIn(run);
  if (homeOf(firstDesign) === 'any' || !isExact(firstDesign))
    return {
      missed: 'Two regions could spend the same money.',
      explanation:
        'If every region decides by itself, each of them can be right, and together they are wrong. For photos, that is fine, because they agree a moment later. For money, somebody has to decide first. Give each account a home region, or ask two of three regions before you say yes.',
      interview: 'Asking two of three regions takes longer. For which parts of a bank is that worth it, and for which is it not?',
    };
  if (homeOf(firstDesign) === 'one')
    return {
      missed: 'The whole world depended on one region.',
      explanation: 'One region for all balances is simple and exact. It is also far away for most people, and when it is gone, everything is. Spread the accounts, and keep a copy of each in another region.',
      interview: 'Which region should be the home of a person who moves from Lisbon to São Paulo?',
    };
  if (screens(firstDesign) && get(firstDesign, 'screening', 'when') === 'each')
    return {
      missed: 'Every transfer waited for a search through long lists.',
      explanation:
        'Neither your customers nor the lists change during a transfer. Compare all customers once a day and whenever a new list arrives, and only look up the result during the transfer. For instant transfers in Europe, the law even says so.',
      interview: 'What do you do with a transfer if one of the two people was put on a list a minute ago?',
    };
  if (failed('noAnswer') || !score.requirements.once)
    return {
      missed: 'You treated silence as a no.',
      explanation:
        'After ten seconds without an answer, there are three possibilities, and “no” is only one of them. Say so. Hold the money, tell the person that it is not clear yet, and ask the other bank until it is.',
      interview: 'What exactly does the screen say at second eleven?',
    };
  if (failed('tableChange'))
    return {
      missed: 'A change to the ledger stopped everybody.',
      explanation:
        'A service that never sleeps has no night for maintenance. Change a table in steps that nobody notices: add an empty column, let new lines fill it, fill the old ones a few at a time, and only then use it.',
      interview: 'How do you rename a column without a moment in which the old or the new code fails?',
    };
  if (failed('regionCut') || !score.requirements.up)
    return {
      missed: 'People could not reach their money.',
      explanation:
        'When a region is cut off, you do not know if it has stopped. If it has not, and another one takes over its accounts, both of them decide. So first make sure that it has stopped, and then move. That takes seconds if it was prepared, and half an hour if it was not.',
      interview: 'How can you make sure that a region has stopped, if you cannot reach it?',
    };
  if (!score.requirements.name)
    return {
      missed: 'People sent money without seeing to whom.',
      explanation: 'An instant transfer cannot be taken back, so the last chance to notice a mistake is before it. Show the name that belongs to the account. That stops typing mistakes, and quite a few thieves.',
      interview: 'The name is almost the same. Do you let the person go on, and what do you show them?',
    };
  return {
    missed: 'Nothing. Three continents, one balance.',
    explanation:
      'You decided who decides. That is the hard part of working in several regions, and all of the rest follows from it. One level is left, and it has everything in it that you have met so far.',
    interview: 'Explain to a customer, in two sentences, why a transfer is sometimes refused although there is enough money.',
  };
}
