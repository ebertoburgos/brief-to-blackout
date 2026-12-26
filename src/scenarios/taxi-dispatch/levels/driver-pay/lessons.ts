import { failedIn } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { get, holds, pays } from './kit';

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const failed = failedIn(run);
  if (!pays(firstDesign))
    return {
      missed: 'The money never left.',
      explanation:
        'A payout is a chain: a scheduler starts a job, the job adds up the rides, a ledger keeps the result, and a connector pays. If one link is missing, nobody gets anything, and nothing looks broken.',
      interview: 'How would you find out at 01:00, and not at 09:00, that nobody will be paid today?',
    };
  if (get(firstDesign, 'scheduler', 'start') === 'clock')
    return {
      missed: 'Your job started while people were still driving.',
      explanation:
        'A day ends at another moment in each city. A job that starts by the clock misses whatever comes later. Start it when the data of the last city is complete, and write down which day each ride belongs to.',
      interview: 'A ride starts at 23:50 and ends at 00:20. Which day is it, and who has to agree?',
    };
  if (!score.requirements.exact)
    return {
      missed: 'You lost cents on every ride.',
      explanation:
        'Half a cent is nothing, and 1.5 million times half a cent is $7,500. Keep exact amounts while you add up, round once at the end, and decide where the last cent goes.',
      interview: 'Three drivers share $10. What do you write in the ledger?',
    };
  if (!score.requirements.done || failed('largeCompany'))
    return {
      missed: 'The money was late.',
      explanation:
        'The slowest machine decides when a job is done, so divide the work into equal parts. Then look at what comes after: a payment company that refuses calls takes four times as long as one that you do not rush.',
      interview: 'You have twice as many machines, and the night is as long as before. Where is the time?',
    };
  if (!score.requirements.proof || failed('refund'))
    return {
      missed: 'Your ledger could not explain its own amounts.',
      explanation:
        'Bookkeepers never erase. They add a line that corrects the old one, so everybody can see what happened and when. An amount is then simply the sum of its lines, and you can work it out for any day.',
      interview: 'How do you show what a driver’s balance was on the first of March?',
    };
  if (!holds(firstDesign))
    return {
      missed: 'Nobody would have stopped a wrong total.',
      explanation:
        'Compare two numbers that were made in different ways: what riders paid you, and what you are about to pay out. This is called reconciliation. When they differ, hold the money back. A late payment is easier to repair than a wrong one.',
      interview: 'Which two numbers in your system must always match, and who compares them?',
    };
  if (failed('noAnswer'))
    return {
      missed: 'Drivers were paid twice, because an answer got lost.',
      explanation: 'No answer does not mean that nothing happened. Send a payment number with each call, the same one when you try again. Then the other side can notice the repeat.',
      interview: 'What do you do if the payment company does not support such numbers?',
    };
  if (failed('winter'))
    return {
      missed: 'An hour that happened twice confused your calculation.',
      explanation:
        'Local time jumps twice a year, and never for all cities on the same night. Store every moment in world time, called UTC, and only turn it into local time when you show it to somebody.',
      interview: 'Which times in your system are for computers, and which are for people?',
    };
  if (failed('release'))
    return {
      missed: 'A careless release stored money as decimal fractions.',
      explanation:
        'Computers store most decimal fractions only nearly right, and small errors add up. Keep money in whole cents, or in a type that is made for money. A test with a million rides would have shown it.',
      interview: 'How would a test find a mistake that is smaller than a cent?',
    };
  if (failed('rerun'))
    return {
      missed: 'A second run added everything again.',
      explanation: 'Every job fails some night, and somebody starts it again. Let it replace the whole day instead of adding to it, so it does not matter how often it runs.',
      interview: 'Which of your jobs can you run twice in a row without fear?',
    };
  return {
    missed: 'Nothing. You handled all four problems.',
    explanation:
      'The totals match, every cent has a line, and a payment that is sent twice is made once. Your drivers trust the numbers. Next, riders want a number that nobody can know for sure: when the taxi arrives.',
    interview: 'How would you convince somebody from outside that this ledger is right?',
  };
}
