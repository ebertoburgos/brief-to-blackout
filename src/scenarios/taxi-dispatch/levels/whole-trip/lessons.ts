import { failedIn } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { paysBy, remembers } from './kit';

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const failed = failedIn(run);
  if (!remembers(firstDesign) || failed('restart'))
    return {
      missed: 'Trips only existed in the memory of a server.',
      explanation:
        'A long job is a list of steps, and each one has to be written down before the next one starts. Then any server can go on where another one stopped. You can save each step yourself, or use a coordinator that does it for you.',
      interview: 'A server stops between two steps. How does another one find out what to do next?',
    };
  if (paysBy(firstDesign) !== 'queue' || failed('bankDown'))
    return {
      missed: 'Your trips waited for a company that did not answer.',
      explanation:
        'You cannot repair somebody else’s system, so do not let your own depend on it. End the trip, put the payment in a queue, and make it when they are back. The rider only wants to get out of the taxi.',
      interview: 'Which steps does a user have to wait for, and which can happen after they have left?',
    };
  if (!score.requirements.stuck || failed('silentDriver'))
    return {
      missed: 'Trips waited forever for a driver who did not answer.',
      explanation:
        'Everything that waits needs an end: a time limit, and a plan for what comes then. This is true for people as well as for machines. Ask the next driver after 15 seconds, and tell the first one that the offer is gone.',
      interview: 'The driver accepts after 16 seconds, and somebody else has the trip already. What happens?',
    };
  if (!score.requirements.paid)
    return {
      missed: 'Some trips were paid twice, or not at all.',
      explanation:
        'When a call gets no answer, you cannot know if it worked. So you have to try again, and it has to be safe. Send the same payment number each time, and the payment company will notice the repeat. This is called an idempotent request.',
      interview: 'Where do you create that number, and why not just before each call?',
    };
  if (failed('doubleTap'))
    return {
      missed: 'One rider got two taxis.',
      explanation:
        'Repeats do not only come from machines. Let the phone make a number for the trip before the first tap, and send it every time. Your servers then return the trip that already exists.',
      interview: 'How long do you have to remember these numbers?',
    };
  if (failed('halfway'))
    return {
      missed: 'Cancelled trips stayed paid.',
      explanation:
        'You cannot put a driver, your database and a payment company into one transaction. So every step gets a second one that undoes it, and you run those backwards when a trip cannot finish. This is called a saga.',
      interview: 'Which of your steps cannot be undone, and where in the order do you put it?',
    };
  if (failed('release'))
    return {
      missed: 'A careless release charged people for looking at a receipt.',
      explanation:
        'A page that only shows something must never change anything. A review would have caught it, and so would a test that opens the receipt twice. A payment number for each trip limits the damage.',
      interview: 'How would you make it impossible to charge one trip twice, whatever the code does?',
    };
  if (!score.requirements.speed)
    return {
      missed: 'Your database had more steps to write than it could handle.',
      explanation: 'Eight steps for each trip add up quickly. Compare your estimate with what the database can do, or let a coordinator save several steps together.',
      interview: 'Which of the eight steps would you still save if you could only afford three?',
    };
  return {
    missed: 'Nothing. You handled all three problems.',
    explanation:
      'Every step is written down, everything that waits has an end, and a repeat does no harm. Next, your client wants to know what a trip should cost while it rains.',
    interview: 'Draw the states of a trip. Which way back is there from each of them?',
  };
}
