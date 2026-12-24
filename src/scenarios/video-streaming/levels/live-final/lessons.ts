import type { Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { failedIn } from '../../site';
import { get, matchServers, shedsExtras, usesCache } from './kit';

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const failed = failedIn(run);
  if (get(firstDesign, 'app', 'scale') === 'auto')
    return {
      missed: 'Your new servers arrived after the crowd.',
      explanation:
        'Automatic scaling reacts to what has happened already, and a new server needs time to start. It is good for slow changes. If you know the time of the rush, start your servers before it.',
      interview: 'When does automatic scaling not help you, and what do you do instead?',
    };
  if (!usesCache(firstDesign) || (matchServers(firstDesign) < 24 && !shedsExtras(firstDesign)) || failed('crowd'))
    return {
      missed: 'The crowd was larger than your system.',
      explanation:
        'You can prepare for a rush in two ways: have enough servers, or need fewer. Decide before the evening what goes first when it gets full. Comments and previews can wait ten minutes, and the match cannot.',
      interview: 'You have half of the servers that you need. How do you give everybody the most important thing?',
    };
  if (!score.requirements.apart || failed('signIn'))
    return {
      missed: 'The match stopped because of something it did not need.',
      explanation:
        'Somebody who is watching has shown who they are already. Give them a ticket that stays valid, and the video no longer depends on accounts. Keep the path of the most important thing as short as you can.',
      interview: 'Name everything that the video depends on. What could you remove from that list?',
    };
  if (failed('feed') || failed('cdnRegion'))
    return {
      missed: 'There was only one way for the pictures.',
      explanation:
        'Follow the match from the stadium to the screen, and look for each step that exists only once. For one evening, a second line and a second company are cheap. Try the switch before you need it.',
      interview: 'How would you find every single point of failure in a live event?',
    };
  if (failed('halfTime'))
    return {
      missed: 'Your servers were gone when the second half began.',
      explanation: 'A quiet moment does not mean that it is over. For a planned event, set a lower limit for the number of servers until the end, and let automatic scaling only add to it.',
      interview: 'Which signals would you use to remove servers, and how long would you wait?',
    };
  if (failed('goal'))
    return {
      missed: 'You sent the crowd to yourself.',
      explanation: 'A message to millions of phones is a rush that you make on your own. Spread it over a few minutes, or put the answer in the message, so that nobody has to open the app.',
      interview: 'Which rushes in your system do you cause yourself?',
    };
  if (failed('newFeature'))
    return {
      missed: 'A release during the match took your servers with it.',
      explanation:
        'Code that was made quickly, with or without an AI assistant, has not met a real crowd yet. Allow no releases on the evening of an event, put new features behind a switch, and test them with as many phones as you expect.',
      interview: 'What are your rules for releases before and during a large event?',
    };
  return {
    missed: 'Nothing. Three million people saw the final.',
    explanation:
      'You prepared for what you knew, gave up what mattered least, and kept the match away from everything that could break. You started with a hundred viewers and one server. This is the same system, one decision at a time.',
    interview: 'Tell the story of this system from its first server to the final. Which decision mattered most?',
  };
}
