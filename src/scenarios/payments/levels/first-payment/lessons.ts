import { failedIn } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { get } from './kit';

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const failed = failedIn(run);
  if (firstDesign.parts.database?.settings.type === 'keyValue')
    return {
      missed: 'Support could not find a payment by email.',
      explanation:
        'A key-value database finds one thing by its key, very fast. “All payments of this email address” does not start from the key, so it has to look at everything. A relational or document database keeps an index for such questions.',
      interview: 'Which questions will people ask about a payment, and which of them start from its number?',
    };
  if (failed('pressTwice') || (!score.requirements.once && get(firstDesign, 'app', 'press') === 'each'))
    return {
      missed: 'Two presses became two payments.',
      explanation:
        'People press again when nothing happens, and phones send again when the line drops. Give each order one payment, and let the second request find the first one. A grey button helps too, but the server has to be sure by itself.',
      interview: 'Two requests for the same order arrive at the same moment, on two servers. How do you make sure that only one of them pays?',
    };
  if (failed('noAnswer') || !score.requirements.once)
    return {
      missed: 'You sent a payment again without knowing what became of the first one.',
      explanation:
        'No answer is not a no. Send a payment number with each call, and the same one when you try again. The card company then notices the repeat and returns its first answer. This is called an idempotency key.',
      interview: 'For how long should the other company remember a payment number, and what if a repeat arrives after that?',
    };
  if (failed('release'))
    return {
      missed: 'New code asked for the same payment thousands of times.',
      explanation:
        'Trying again is good, and trying again at once and forever is an attack on your partner. Wait longer after each try, stop after a few, and never repeat a clear no, such as an expired card.',
      interview: 'Which answers of the card company are worth another try, and which are final?',
    };
  if (failed('restart'))
    return {
      missed: 'A server stopped, and took what it knew with it.',
      explanation:
        'Save the payment as “started” before you ask for the money, and as “paid” or “refused” after the answer. When a server comes back, it looks for payments that are still “started”, and asks what became of them.',
      interview: 'Which states can a payment have, and which of them may it leave again?',
    };
  return {
    missed: 'Nothing. Every order was paid exactly once.',
    explanation:
      'You expected each step to stop halfway: the press of a button, the call to the card company, and your own server. That is most of what makes payments hard. In the next level, there are twenty times as many of them.',
    interview: 'The card company needs a second for each payment. What does your server do in that second?',
  };
}
