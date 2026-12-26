import { failedIn } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { get, usesStorage } from './kit';

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const failed = failedIn(run);
  if (!usesStorage(firstDesign))
    return {
      missed: 'The database was busy with photos.',
      explanation:
        'A photo is thousands of times larger than the text of a post. Keep photos in file storage, which sends them straight to phones, and save only their address in the database.',
      interview: 'Which part of a post belongs in a database, and which part does not?',
    };
  if (firstDesign.parts.database.settings.type === 'keyValue')
    return {
      missed: 'A key-value database had to search for the posts of a feed.',
      explanation:
        'A key-value database finds one thing by its key. A feed asks for the newest posts of many people, which is a search. A relational or document database with an index answers that directly.',
      interview: 'Write down the question that a feed asks. Which index would answer it?',
    };
  if (get(firstDesign, 'app', 'page') === 'all' || !score.requirements.light)
    return {
      missed: 'Every feed was much larger than what people look at.',
      explanation:
        'Send the first 20 posts with small photos, and the next 20 when somebody scrolls. To continue, ask for posts that are older than the last one shown. That stays quick, and skips nothing when new posts arrive meanwhile.',
      interview: 'Somebody scrolls down while friends are posting. How do you find the next page without showing a post twice?',
    };
  if (!score.requirements.once || failed('doubleTap'))
    return {
      missed: 'The same like was counted more than once.',
      explanation:
        'A phone that gets no answer cannot know whether its request arrived, so it tries again. Save the like as “this person, this post”, which can only exist once. Then a repeat changes nothing.',
      interview: 'Which requests in your system can safely arrive twice, and which cannot?',
    };
  if (failed('askEach'))
    return {
      missed: 'One feed became dozens of questions to the database.',
      explanation:
        'Asking for a list, and then once more for each item on it, is a very common mistake, also in AI-written code. It works in a test with three posts. Ask for all authors in one question, and count the questions in a review.',
      interview: 'How many times does your server ask the database for one page, and does that grow with the page?',
    };
  if (failed('festival'))
    return {
      missed: 'Your server was busy making small copies while people waited.',
      explanation:
        'Somebody who posts a photo only needs to know that it is saved. Work that nobody waits for can happen a moment later. In the next level, a queue does exactly that.',
      interview: 'What must be finished before you answer a request, and what can wait?',
    };
  return {
    missed: 'Nothing. Your network got through its first day.',
    explanation:
      'You kept each request small: a few posts, small photos, and one question to the database. That works while a feed can be put together at the moment somebody opens it. In the next level, there are too many people for that.',
    interview: 'What happens to your feed when everybody follows ten times as many people?',
  };
}
