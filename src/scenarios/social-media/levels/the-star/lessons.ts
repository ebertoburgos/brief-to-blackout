import { failedIn } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { pulls, usesCache, usesCdn } from './kit';

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const failed = failedIn(run);
  if (!score.requirements.star)
    return {
      missed: 'One post was written into ten million feeds.',
      explanation:
        'Adding each post to every feed is right for people with 200 followers, and wrong for a star. Many social networks do both: posts of normal people go into feeds right away, and posts of the few stars are added when somebody opens their feed.',
      interview: 'Who has the most followers in your system, and what does one post of theirs cost?',
    };
  if (!score.requirements.friends || failed('starPost'))
    return {
      missed: 'Everybody else waited behind the star.',
      explanation:
        'A queue that takes the oldest job first lets one enormous job block thousands of small ones. Give each author a turn, use a separate queue for large jobs, or keep the large job out of the queue.',
      interview: 'What is the largest job that can enter your queue, and who waits behind it?',
    };
  if (pulls(firstDesign) && !usesCache(firstDesign))
    return {
      missed: 'Every feed asked the database for the same few posts.',
      explanation:
        'If you add posts of stars at the moment of reading, everybody needs the same posts. That is ideal for a cache, because one answer serves millions of people.',
      interview: 'You move work from writing to reading. What do you need so that reading stays quick?',
    };
  if (!usesCdn(firstDesign))
    return {
      missed: 'Your servers sent out every photo themselves.',
      explanation: 'A CDN keeps a copy of a popular photo close to people. Your servers send it once, instead of a million times.',
      interview: 'Which part of your traffic is the same for everybody?',
    };
  if (failed('comments'))
    return {
      missed: 'Each visitor loaded 400,000 comments.',
      explanation:
        'Any list can grow without an end: comments, likes, followers. Decide for each one how much you load at a time, before somebody famous finds out for you.',
      interview: 'Which lists in your design have no limit?',
    };
  if (failed('newName'))
    return {
      missed: 'Her old name was still in millions of feeds.',
      explanation:
        'Copies make reading quick, and changes slow. Copy what never changes, such as the number of a post, and look up what can change, such as a name.',
      interview: 'What did you copy to make reading faster, and what happens when it changes?',
    };
  if (failed('repeatedJobs'))
    return {
      missed: 'A careless release filled the queue with the same posts.',
      explanation:
        'No answer does not mean that it failed. Give each job a number, so the queue can refuse one that it has already. And read AI-written code for what it does when something is slow.',
      interview: 'How does your queue know that two jobs are the same?',
    };
  if (failed('concert'))
    return {
      missed: 'More people came than your servers could take.',
      explanation: 'Suggestions and counters are nice, but nobody comes for them. Know what you can switch off, and practise it once.',
      interview: 'What do you switch off first, and how long does it take?',
    };
  return {
    missed: 'Nothing. The star and her fans are happy, and so is everybody else.',
    explanation:
      'You saw that one rule does not fit everybody. Most accounts are small and a few are enormous, and good designs treat them differently. The next level is about what people must not see.',
    interview: 'Where in your system are a few customers a thousand times larger than the others?',
  };
}
