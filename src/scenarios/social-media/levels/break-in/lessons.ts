import { failedIn } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { hasVault } from './kit';

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const failed = failedIn(run);
  if (failed('passwords'))
    return {
      missed: 'Stolen passwords from another company opened accounts here.',
      explanation:
        'People use the same password in many places, so a right password proves very little. Ask for a second proof on a new device, such as a code on the phone. Blocking addresses only buys time, because attackers rent new ones.',
      interview: 'Somebody signs in with the right name and the right password. Why might you still not let them in?',
    };
  if (failed('key'))
    return {
      missed: hasVault(firstDesign) ? 'The key of your database was used by a stranger.' : 'It took far too long to replace a key.',
      explanation:
        'A key that has been public for a minute has been copied. Deleting the page does not help, only a new key does. Keep keys in a vault and never in code, so that changing one takes seconds, and practise it.',
      interview: 'How long would it take you to replace every password that your own servers use?',
    };
  if (failed('search'))
    return {
      missed: 'A visitor wrote a command, and your database ran it.',
      explanation:
        'Never build a database command out of what somebody typed. Pass the text separately, as a parameter, so it stays text. A firewall knows the usual tricks and gives you time, and servers with few rights give away less.',
      interview: 'One of your servers does whatever an attacker wants. What is the most it can read?',
    };
  if (!score.requirements.tell)
    return {
      missed: 'Something may have been taken, and you could not say whose data it was.',
      explanation:
        'Break-ins are often found weeks later. In Europe, you have 72 hours to report one that puts people at risk. An access log that nobody can change, and that goes back a year, tells you who read what.',
      interview: 'A newspaper calls and says that your data is for sale. What do you look at first?',
    };
  if (!score.requirements.out)
    return {
      missed: 'A stolen phone stayed signed in for a month.',
      explanation:
        'After somebody signs in, their ticket is as good as the password. Let it end after an hour and renew it quietly, and you can refuse the next renewal. Changing a password should end all tickets.',
      interview: 'Somebody changes their password. What happens on the devices that are already signed in?',
    };
  if (failed('robots'))
    return {
      missed: 'Robots kept everybody else out.',
      explanation:
        'You cannot buy enough servers to win against a hundred thousand hacked machines. Let a network that is much larger than yours take the flood in, and arrange that before you need it. Paying only shows that you pay.',
      interview: 'How do you tell a crowd of fans from a flood of robots?',
    };
  if (failed('copies') || failed('oldAccount'))
    return {
      missed: 'Somebody read far more than they needed, and every single request looked fine.',
      explanation:
        'Not every thief breaks in. Some have an account. Limit how much each account can read, close accounts on the day when somebody leaves, and look at who reads unusually much.',
      interview: 'Each request is allowed, and all of them together are a theft. How do you notice?',
    };
  if (failed('locked'))
    return {
      missed: 'A stranger locked your data.',
      explanation:
        'Backups that are stored away from the database, and that nobody can delete, make this a bad morning instead of the end. Try to restore one now and then, because a backup that was never tested is only a hope.',
      interview: 'When did you last bring back a backup, and how long did it take?',
    };
  return {
    missed: 'Nothing. They tried every door, and all of them held.',
    explanation:
      'No single guard is enough, so you put several behind each other: a wall, a second proof, few rights, keys that can change, and a log. Next, the trouble comes from people who use the network exactly as it was made.',
    interview: 'Which of your guards would you give up last, and why?',
  };
}
