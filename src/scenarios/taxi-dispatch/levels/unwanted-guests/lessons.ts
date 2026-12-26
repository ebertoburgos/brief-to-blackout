import { failedIn } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { usesSignIn } from './kit';

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const failed = failedIn(run);
  if (!usesSignIn(firstDesign) || !score.requirements.accounts || failed('passwords'))
    return {
      missed: 'A password was all that stood between a stranger and a driver’s pay.',
      explanation:
        'People use one password in many places, so some of yours are known already. Limit the tries, and ask for a second proof on a new device. Ask again before something important, such as a new bank account.',
      interview: 'Which actions in your app need more proof than being signed in?',
    };
  if (!score.requirements.private)
    return {
      missed: 'Too many people could see where somebody went.',
      explanation:
        'Data that nobody can open cannot be stolen from them. Give each person only what they need for their work, and show strangers no more than the map needs. This is called least privilege.',
      interview: 'A support agent has to help with one lost bag. What exactly may they open, and for how long?',
    };
  if (failed('leakedKey'))
    return {
      missed: 'A key was public, and it took you too long to replace it.',
      explanation:
        'Keys leak, in code, in pictures and in chats. So never write one into the code, and make replacing it a matter of seconds. Deleting the page does not help, because robots copy such keys within minutes.',
      interview: 'How would you replace every key you have today, without stopping the service?',
    };
  if (!score.requirements.prove || failed('insider'))
    return {
      missed: 'You could not say who had opened which trip.',
      explanation:
        'Some attacks come from inside, with a real account. An access log that nobody can change shows them, and it answers the people whose data it is. Close accounts on the day somebody leaves.',
      interview: 'Who reads your access log, and what would make them look twice?',
    };
  if (failed('fakeTaxis'))
    return {
      missed: 'You believed whatever a phone told you.',
      explanation:
        'A phone belongs to its user, so everything it sends can be made up: the place, the time, and the price. Check on your side if it is possible. No car crosses a city in four seconds.',
      interview: 'Which numbers does your server take from a phone, and which should it work out itself?',
    };
  if (failed('injected'))
    return {
      missed: 'Text from a form was run as a command.',
      explanation:
        'Never build a command out of text that somebody typed. Pass it separately, and the database will treat it as text, whatever it says. Have a person review code that touches your data, also when an AI assistant wrote it.',
      interview: 'Your firewall blocks this attack. Why do you still have to repair the code?',
    };
  if (failed('copycat'))
    return {
      missed: 'Somebody copied your map, one corner at a time.',
      explanation: 'Each question was allowed, and all of them together were not. Limit how much one user can ask in a minute, and look for visitors who behave like no person would.',
      interview: 'How do you slow down a robot without annoying your best customers?',
    };
  if (failed('flood') || !score.requirements.errors)
    return {
      missed: 'Robots took all the room, and riders got nothing.',
      explanation:
        'You cannot win this with more servers, because the attacker’s machines cost them nothing. Let somebody with a very large network take in the flood, and pass on what looks like people.',
      interview: 'How do you tell a flood of robots from a stadium that has just emptied?',
    };
  if (failed('ransom'))
    return {
      missed: 'A stranger locked your data, and you had to give in or start over.',
      explanation:
        'Backups help, if the attacker cannot reach them, and if you have tried to restore them. Keep them apart from everything else, with a key of their own.',
      interview: 'When did you last restore a backup, and how long did it take?',
    };
  return {
    missed: 'Nothing. You handled all four attacks.',
    explanation:
      'People see only what they need, a stolen password is not enough, and you know who opened what. No lock is perfect, so what counts is how fast you notice and act. One last night is waiting: New Year’s Eve.',
    interview: 'Somebody has been inside your system for a month. How would you find out?',
  };
}
