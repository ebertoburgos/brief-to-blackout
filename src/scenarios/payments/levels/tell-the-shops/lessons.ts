import { failedIn } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { leavesNothingOut, ownLines, usesFeed, usesQueue } from './kit';

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const failed = failedIn(run);
  if (!usesFeed(firstDesign) && !usesQueue(firstDesign))
    return {
      missed: 'You called the shops during the payment.',
      explanation:
        'Then a payment is only as fast and as reliable as the computer of the shop. If the call fails, there is nowhere to keep the message. Save the payment, let the shopper go, and tell the shop from a place that can wait and try again.',
      interview: 'A shop wants to stop a payment if it has sold out in the meantime. Would you still tell it afterwards?',
    };
  if (!leavesNothingOut(firstDesign))
    return {
      missed: 'Some payments were saved, and their message never left.',
      explanation:
        'Saving a payment and writing a message are two steps, and a server can stop between them. Save the message in the same step as the payment, which is called an outbox. Or let a change feed read the ledger, so that the payment itself is the message.',
      interview: 'Why does it not help to write the message first, and the payment after it?',
    };
  if (!ownLines(firstDesign) || failed('shopDown'))
    return {
      missed: 'One shop that was down held up all the others.',
      explanation:
        'In one line, everybody waits for the slowest. Give each shop a line of its own, and wait longer after each try. Then a shop that is down costs you some space, and nobody else notices.',
      interview: 'You have 5,000 shops and 8 machines. How do you give each shop its own line without 5,000 programs?',
    };
  if (failed('falsePaid') || !score.requirements.true)
    return {
      missed: 'Shops believed a message that was not from you.',
      explanation:
        'The address of a shop’s system is not a secret, so anybody can send something there. Sign each message with a key that only you and the shop have, and put the time in it, so that an old message cannot be sent again. A shop that is not sure can always ask you.',
      interview: 'Why does the time belong in the signature, and how old may a message be?',
    };
  if (failed('release') || !score.requirements.soon)
    return {
      missed: 'Your sender could not keep up.',
      explanation: 'A message should say what happened, and not everything that is known. Small messages leave room for bad days. If a shop needs more, it can ask for it, at its own speed.',
      interview: 'What would you put into a message about a payment, and what would you leave out on purpose?',
    };
  if (!score.requirements.days)
    return {
      missed: 'Shops that were away for a night lost their messages.',
      explanation: 'Three tries take a minute, and a flood takes longer. Keep trying for days, with pauses that grow, and keep a list that a shop can download when it is back.',
      interview: 'After how many days would you give up, and whom would you tell?',
    };
  return {
    missed: 'Nothing. Every shop knows what it has to know.',
    explanation:
      'You expected the other side to be slow, away or fooled, and none of it was your problem for long. In the next level, somebody else sends messages to you: the bank. And its numbers are different from yours.',
    interview: 'You are now the shop, and get such messages from somebody else. What do you do with each one, step by step?',
  };
}
