import { failedIn } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { get } from './kit';

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const failed = failedIn(run);
  if (failed('midnight') || !score.requirements.speed)
    return get(firstDesign, 'app', 'scale') === 'auto'
      ? {
          missed: 'Your new servers arrived when midnight was over.',
          explanation: 'Automatic scaling reacts to what has already happened. Midnight comes every year at the same time, so start the servers before it, and let people wait for nothing.',
          interview: 'Which crowds can you see coming, and which ones can you not?',
        }
      : {
          missed: 'There were not enough servers at midnight.',
          explanation:
            'Work out the busiest minute, not the average evening. Then have the servers ready before it, or decide in advance what the app can do without. A plain app that works is better than a full one that does not.',
          interview: 'In which order would you switch off the parts of your app, and who decides it?',
        };
  if (!score.requirements.price)
    return {
      missed: 'The formula did what it was told, and people paid nine times the price.',
      explanation: 'A formula only knows numbers. It does not know what is fair, or what the news will say tomorrow. Put a limit around everything that sets a price on its own.',
      interview: 'What else in your system decides something on its own, and what is its limit?',
    };
  if (!score.requirements.rides || failed('centre'))
    return {
      missed: 'One building was gone, and the rides with it.',
      explanation:
        'Servers in a second city are not enough. The data has to be there too, copied all the time. And practise the move to the other side, because a plan that nobody has tried is only a hope.',
      interview: 'Your copy is one second behind when the building burns. What have you lost?',
    };
  if (failed('bankDown'))
    return {
      missed: 'Nobody could get home, because another company was down.',
      explanation: 'Ask of every company that you depend on: must this happen now? A payment can wait in a queue, and a rider in the snow cannot.',
      interview: 'What does your app do when each of its partners is away for an hour?',
    };
  if (failed('fireworks'))
    return {
      missed: 'A surprise on the busiest night of the year.',
      explanation: 'Many failures begin with a change. Close the door for new code before a big night, and keep the last version ready, so that going back takes seconds.',
      interview: 'What if a real mistake has to be repaired tonight? How do you make an exception?',
    };
  if (failed('ghosts'))
    return {
      missed: 'Your taxis were waiting for riders who did not exist.',
      explanation:
        'If something is free for you to offer, somebody will take all of it. Closing accounts buys a minute. Asking for something that is hard to fake, such as a card, ends it.',
      interview: 'How do you ask for more proof without losing your honest new customers?',
    };
  if (failed('robots') || failed('network') || !score.requirements.errors)
    return {
      missed: 'Too much arrived at once, and riders got nothing.',
      explanation: 'Not every request is a rider, and not every request is urgent. Sort out the robots before they reach you, and let phones wait a random moment before they ask again.',
      interview: 'How can your own app make a crowd worse?',
    };
  return {
    missed: 'Nothing. Everybody got home, and nobody paid too much.',
    explanation:
      'You were ready for what you could know, and quick with what you could not. You limited what decides on its own, and kept a second copy of what you cannot lose. That is what running a city is about. Happy New Year!',
    interview: 'Next year, there will be four million people. What breaks first?',
  };
}
