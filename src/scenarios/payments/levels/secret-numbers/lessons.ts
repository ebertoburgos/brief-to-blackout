import { failedIn } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { get, hasVault, numbersStayOut } from './kit';

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const failed = failedIn(run);
  if (!hasVault(firstDesign))
    return {
      missed: 'Card numbers were in your own database.',
      explanation:
        'Encrypting them helps less than it seems, because your servers need the key to read them, and so does whoever breaks in. A vault keeps the numbers and gives out tokens instead. A token works for payments through you, and is worth nothing anywhere else.',
      interview: 'What can a thief do with a list of tokens, and what can they do with access to one of your servers?',
    };
  if (!numbersStayOut(firstDesign))
    return {
      missed: 'Card numbers passed your servers on their way to the vault.',
      explanation:
        'Every system that sees a card number has to be protected and audited like the vault itself, even if the number only passes. Let the page of the shopper send it straight to the vault, or swap it at the gate, and your servers never see anything but tokens.',
      interview: 'Name five places where a request can leave a copy of itself on its way through a system.',
    };
  if (failed('newForm'))
    return {
      missed: 'New code wrote card numbers into a log.',
      explanation:
        'Logs are copied, searched and kept for a long time, by people who never think of them as secret. Going back a version stops new numbers. The old ones have to be erased as well, also from the copies. A test that searches the log for card numbers finds this in a minute.',
      interview: 'How would you make it impossible, and not just forbidden, to log a card number?',
    };
  if (failed('bots'))
    return {
      missed: 'Robots used you to test stolen cards.',
      explanation:
        'Thieves pay tiny amounts to see which cards still work. The amounts do not hurt, but the card company sees thousands of bad cards from you, and starts to refuse good ones. Limits per shop, per address and per card, and a puzzle for odd visitors, make you a bad place for this.',
      interview: 'A robot uses a new address for each card. What else do its payments have in common?',
    };
  if (failed('stolenKey'))
    return {
      missed: 'Somebody else had the key of a shop for too long.',
      explanation: 'Closing the shop punishes the wrong one. Give out a second key, let the shop move to it while both work, and then end the first. That is quick only if you have done it before.',
      interview: 'How can you tell a shop from somebody who has its key?',
    };
  if (!score.requirements.chain && get(firstDesign, 'cardVault', 'token') === 'shop')
    return {
      missed: 'A saved card did not work in the other shops of its chain.',
      explanation: 'A token for one shop is the safest choice, because a thief can use it nowhere else. For a chain, that is too strict. Decide on purpose where a token works, and keep that circle as small as the business allows.',
      interview: 'Two shops of a chain are sold to somebody else. What happens to the saved cards?',
    };
  return {
    missed: 'Nothing. The auditor left early.',
    explanation:
      'You did not protect card numbers everywhere. You made sure that they are almost nowhere. That idea works for passwords, health records and addresses as well. In the next level, you keep something else that people want: their money.',
    interview: 'Which other data in a company of this kind should live in a vault, and which should not be kept at all?',
  };
}
