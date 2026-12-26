import { failedIn } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { builtBy, usesFeeds } from './kit';

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const failed = failedIn(run);
  if (!usesFeeds(firstDesign))
    return {
      missed: 'Every feed was put together again each time somebody opened it.',
      explanation:
        'People read about twenty times as often as they post. So do the work when somebody posts: add the post to the finished feed of each follower. This is called fan-out on write. Reading is then a single step.',
      interview: 'How often is this data read, and how often does it change? Where does the work belong?',
    };
  if (builtBy(firstDesign) === 'servers')
    return {
      missed: 'Your servers wrote thousands of feeds while people waited.',
      explanation:
        'Save the post, put a job in a queue, and answer. Feed builders do the rest at their own speed. If there is a rush, the queue becomes longer, but nobody gets an error.',
      interview: 'What does the person who posts have to wait for, and what not?',
    };
  if (!score.requirements.fresh || failed('match'))
    return {
      missed: 'New posts piled up faster than they were written into feeds.',
      explanation:
        'One post becomes hundreds of writes, so a small rush of posts is a large rush of work. Have some spare builders, and when that is not enough, begin with the people who are looking right now.',
      interview: 'What do you multiply to know how much work one post is?',
    };
  if (failed('builderStops') || failed('twice'))
    return {
      missed: 'Some feeds missed a post, or had it twice.',
      explanation:
        'Remove a job from the queue only when it is finished, and it is never lost. Then the same job may run twice, so adding a post that is already there must change nothing. The two belong together.',
      interview: 'Your worker stops halfway. What is lost, and what is done twice?',
    };
  if (!score.requirements.own)
    return {
      missed: 'People did not see their own post.',
      explanation:
        'A feed that is a few seconds behind is fine for posts of others, but not for your own. Add somebody’s own new post when you show them their feed. This is called reading your own writes.',
      interview: 'Which delay do your users accept, and which one looks like a mistake?',
    };
  if (failed('emptyStore'))
    return {
      missed: 'The feed store was empty, and the database had to answer everything.',
      explanation:
        'What lives in memory will be gone one day. The database still has every post, so nothing is lost, but it cannot serve everybody at once. Fill the store slowly, and show something simpler in the meantime.',
      interview: 'Your cache is empty at the busiest moment of the day. What do users see in the first minute?',
    };
  return {
    missed: 'Nothing. Feeds were ready before people asked for them.',
    explanation:
      'You moved the work from reading to posting, and kept the slow part out of sight. It works because nobody has too many followers. In the next level, somebody has ten million.',
    interview: 'When is it better to put a feed together at the moment somebody reads it?',
  };
}
