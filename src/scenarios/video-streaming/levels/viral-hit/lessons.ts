import type { Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { failedIn } from '../../site';
import { get, notifiedBy, usesCache } from './kit';

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const failed = failedIn(run);
  if (!usesCache(firstDesign) || failed('stampede'))
    return {
      missed: 'Thousands of requests asked the database for the same answer at once.',
      explanation:
        'When a popular answer expires, everybody misses it at the same moment. This is called a cache stampede. Let one request fetch the new answer, and give the others the old one for a moment.',
      interview: 'What happens in the first second after your most popular cache entry expires?',
    };
  if (failed('hotKey'))
    return {
      missed: 'One machine did nearly all the work, while three others waited.',
      explanation:
        'Dividing data over machines spreads different keys, not a single popular one. For such a hot key, keep a copy on every machine, or remember it inside the servers for a second.',
      interview: 'You double the number of cache machines, and the busiest one is as busy as before. Why?',
    };
  if (notifiedBy(firstDesign) !== 'topic')
    return {
      missed: 'Your servers were busy telling followers about a video.',
      explanation:
        'Publishing is one event with many receivers. Announce it once on a topic, and let each receiver do its own work at its own speed: notifications today, search and recommendations tomorrow.',
      interview: 'When do you choose a queue, and when a publish-subscribe topic?',
    };
  if (!score.requirements.notify || failed('slowReceiver'))
    return {
      missed: 'Followers heard about the video too late.',
      explanation:
        'One new video can mean millions of messages, which is called fan-out. Divide the messages by the time you have, and count the workers from there. For the largest channels, followers can also fetch the news themselves.',
      interview: 'A creator with 50 million followers publishes. What do you do differently?',
    };
  if (get(firstDesign, 'database', 'type') === 'columnar' || !score.requirements.errors || !score.requirements.speed)
    return {
      missed: 'A database or your servers had more work than they could do.',
      explanation:
        'Watch history is written all the time and read by one viewer at a time. A wide-column database is made for that. The name sounds like column storage, but that one is for adding up billions of rows.',
      interview: 'How is the watch history written and read, and which database follows from that?',
    };
  if (!score.requirements.once)
    return {
      missed: 'Some followers got the same notification more than once.',
      explanation:
        'Most messaging systems promise that a message arrives at least once, so repeats are normal. The receiver has to notice them, for example by remembering which follower has got which message.',
      interview: 'Where in your design can the same message arrive twice, and who notices?',
    };
  if (failed('counter'))
    return {
      missed: 'All views waited to change the same number.',
      explanation:
        'One row can only be changed by one request at a time. Spread the count over many rows and add them up when somebody asks. The number is a moment old, which nobody minds for views.',
      interview: 'Which number in your system does everybody change, and how exact must it be?',
    };
  if (failed('carelessRetry'))
    return {
      missed: 'A careless release turned each failure into more traffic.',
      explanation:
        'Trying again at once makes an overload worse. Wait longer after each try, add some chance to the wait, and stop after a few times. A reviewer or a test with failures in it would have caught this.',
      interview: 'What does your system do when a call fails, and what if all calls fail?',
    };
  if (failed('evenBigger'))
    return {
      missed: 'The second wave was larger than your servers.',
      explanation:
        'You cannot always add machines in time. Decide beforehand which parts of a page people can live without, so you can switch them off within seconds.',
      interview: 'Your traffic doubles in 20 seconds. What do you switch off first?',
    };
  return {
    missed: 'Nothing. You handled all three problems.',
    explanation:
      'You found the places where everybody needs the same thing, and made copies, let one ask for all, or passed the work on. All of it still runs in one data centre. The next level is a bad day there.',
    interview: 'What becomes a bottleneck when traffic is uneven, but not when it is even?',
  };
}
