import { failedIn } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { keepsLog, smallRights } from './kit';

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const failed = failedIn(run);
  const watched = (firstDesign.parts.monitoring?.settings.signals ?? []) as string[];
  if (!watched.includes('toThief') && !watched.includes('copied'))
    return {
      missed: 'All lights were green while the money left.',
      explanation:
        'Monitoring usually asks if the system works. For an attacker, it works very well. Watch the business too: refunds without a purchase, accounts that read far too much, people who work at 3 in the morning. These numbers find a thief before the bank does.',
      interview: 'Which three numbers of a payment company would you show to somebody who looks for thieves?',
    };
  if (failed('refunds') || !score.requirements.money)
    return {
      missed: 'A stolen account could send money away.',
      explanation:
        'First stop the attacker, and then clean up. A new password is not enough, because whoever is signed in stays signed in. End everything that the account has open. A key inside the computer prevents the next one, because it does not work on a false page. And with a limit, one stolen account is a small loss.',
      interview: 'You block the account of a colleague at 3 in the morning. What do you check in the next ten minutes?',
    };
  if (failed('key') || failed('library'))
    return {
      missed: 'A stolen key worked for too long.',
      explanation:
        'A key that somebody has seen has to be replaced, not hidden. If it is in the code of twenty servers, nobody dares to do that at night. If it is in a vault, it takes a few seconds. So practise it on a quiet day.',
      interview: 'How would you find every key in your code, and who is allowed to know the new ones?',
    };
  if (failed('copying') || !smallRights(firstDesign))
    return {
      missed: 'One account could read all of your customers.',
      explanation:
        'Trust is a good way to work with people, and a bad way to set up accounts. Any account can be stolen. Give each one what its work needs, and notice when it suddenly reads a thousand times more than yesterday.',
      interview: 'Support needs to help any customer. How do you give them that, without giving them everybody?',
    };
  if (failed('traces') || !keepsLog(firstDesign))
    return {
      missed: 'Nobody could say afterwards what had happened.',
      explanation:
        'In many countries, you have to tell people within days which of their data was seen. That is only possible with a record that an attacker cannot change, kept long enough. Attackers are often inside for weeks before somebody notices.',
      interview: 'How do you make sure that not even your most powerful account can change that record?',
    };
  if (failed('locked'))
    return {
      missed: 'A stranger locked your data, and there was no copy.',
      explanation: 'A backup helps against thieves only if the stolen account cannot delete it. Keep it apart, with rights of its own, and bring it back once in a while to see if it works.',
      interview: 'The attacker was inside for three weeks. Which backup do you trust?',
    };
  return {
    missed: 'Nothing. They got in, and got nowhere.',
    explanation:
      'You did not rely on one strong wall. Somebody with a stolen password met a second proof, a small account, a limit, and a record of every step. Each of them can fail, and all of them together hardly ever do.',
    interview: 'It is Monday, and it is over. What do you tell the shops, the authorities, and the colleague who clicked?',
  };
}
