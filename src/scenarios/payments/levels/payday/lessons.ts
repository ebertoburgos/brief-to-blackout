import { failedIn } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { get, isWatched } from './kit';

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const failed = failedIn(run);
  if (isWatched(firstDesign) && get(firstDesign, 'approval', 'hold') === 'all')
    return {
      missed: 'People had to look at every single payout.',
      explanation:
        'That sounds safe, and it is not. Nobody can read 50,000 payouts, so people stop reading and press “yes”. Let them see the few that are odd: a new account, or an amount that does not fit the sales. Then they have time to think.',
      interview: 'How would you decide which 1% of all payouts a person should look at?',
    };
  if (failed('restart') || (!score.requirements.amount && !failed('fees')))
    return {
      missed: 'Shops were paid twice after the job had stopped.',
      explanation:
        'Any job can stop halfway, so it must be safe to start it again. Remember each shop that is done, and give each payout a number made of the shop and the day. Then even a job that knows nothing cannot pay twice, because the bank recognises the number.',
      interview: 'Why should the number be made of the shop and the day, and not be a new one for each try?',
    };
  if (failed('newAccount') || !score.requirements.seen)
    return {
      missed: 'Money went to an account that nobody had checked.',
      explanation:
        'Thieves do not have to break into your system. They change where the money goes, and wait for payday. Wait a few days after each change, and ask the owner in a way that the thief does not control, such as a call to the number that you have had for years.',
      interview: 'A real shop has to change its account today, and cannot wait two days. What do you offer it?',
    };
  if (!score.requirements.covered)
    return {
      missed: 'You paid out money that shoppers could still ask for.',
      explanation:
        'A sale is not final on the day of the payment. If the shop has been paid in full and then closes, the refunds are yours. Keep a small part of each payout for a while, and more for shops that sell something long before they deliver it, such as tickets.',
      interview: 'Which kinds of shops would you ask to leave more money with you, and how would you explain it to them?',
    };
  if (failed('fees') || failed('returned'))
    return {
      missed: 'Wrong payouts went on for too long.',
      explanation:
        'Stop first, and look for the reason after that. Every minute sends hundreds of payouts that somebody has to get back by hand. Compare the total before the first one leaves: what goes out must be what came in, minus your fee.',
      interview: 'Which numbers would you compare before a payout run, so that a mistake like this never starts?',
    };
  if (!score.requirements.time)
    return {
      missed: 'The bank closed before you were done.',
      explanation: 'Your speed is the speed of the slowest part, and here that is the bank. Sending faster than it accepts makes it slower. Start early, stay just below its limit, and leave time for something to go wrong.',
      interview: 'Would you rather have one large run or many small ones, and what does each of them cost you?',
    };
  return {
    missed: 'Nothing. 50,000 shops have been paid, and nobody is on a beach.',
    explanation:
      'You made it safe to stop, safe to start again, and hard to steal. That matters more than speed, because this money does not come back. In the next level, the thieves come in through the front door, and pay with somebody else’s card.',
    interview: 'If you could undo payouts for an hour, which parts of your design would you still need?',
  };
}
