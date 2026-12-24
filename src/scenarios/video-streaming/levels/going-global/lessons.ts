import type { Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { indexIsFed, usesCdn, usesIndex } from './kit';

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const failed = (kind: string) => ['late', 'missed'].includes(run.moments.find((moment) => moment.kind === kind)?.outcome ?? 'handled');

  if (!usesCdn(firstDesign))
    return {
      missed: 'Every video travelled from Europe to each viewer.',
      explanation:
        'Files that never change can be copied close to the people who want them. A CDN does that in hundreds of places, and it takes most of the traffic away from you.',
      interview: 'Which parts of your site can a CDN keep, and for how long?',
    };
  if (!score.requirements.speed)
    return {
      missed: 'Pages had to cross an ocean several times.',
      explanation:
        'A round trip from Asia to Europe takes about 150 ms, and no server can shorten it. Either fewer trips cross the ocean, or the answer has to be closer: servers and data in each region, or pages kept in a CDN.',
      interview: 'A page takes 80 ms in Europe and 600 ms in Asia. Where does the time go?',
    };
  if (!usesIndex(firstDesign))
    return {
      missed: 'The database had to read every title for each search.',
      explanation:
        'Finding words inside texts is a job of its own. A search index stores for each word which titles contain it, and also finds misspelled words.',
      interview: 'Why is an ordinary database index of little use for the middle of a title?',
    };
  if (!indexIsFed(firstDesign) || failed('staleSearch'))
    return {
      missed: 'The search index was behind the database.',
      explanation:
        'An index is a copy, and copies fall behind. Feed it from the changes in the database, watch how far behind it is, and be able to build it again from the start.',
      interview: 'Your search index and your database disagree. Which one is right, and how do you repair the other?',
    };
  if (!score.requirements.own || failed('oldTitle'))
    return {
      missed: 'Creators did not see their own changes.',
      explanation:
        'Copies are a moment behind, which nobody minds for other people’s videos. For your own change it looks like a bug. Read it from the main database for a short time after saving.',
      interview: 'Which data may be a few seconds old, and for whom?',
    };
  if (failed('carelessRelease'))
    return {
      missed: 'One careless release switched off your CDN.',
      explanation:
        'Code that nobody has reviewed can look right and pass its own tests. Going back to the last good version is the fastest answer. Releasing to a few users first keeps the damage small.',
      interview: 'How does your team find out that a release is bad, and who can undo it?',
    };
  if (failed('removedFilm') || failed('licence'))
    return {
      missed: 'The CDN kept showing something that it should not.',
      explanation:
        'A CDN answers without asking you. Decide beforehand how to remove a copy, and what makes two answers different, such as the country of the viewer.',
      interview: 'You delete a file. Name every place that still has a copy.',
    };
  if (failed('lostLink'))
    return {
      missed: 'One broken connection cut off a continent.',
      explanation: 'Connections between continents do fail. Know the other route before you need it, and try it out on a quiet day.',
      interview: 'What still works in Asia when it cannot reach Europe?',
    };
  return {
    missed: 'Nothing. You handled all three problems.',
    explanation:
      'What viewers need is close to them, and you know how old each copy may be. So far, the traffic was spread over many videos. The next level is about what happens when it is not.',
    interview: 'Which would you build first for a new continent: servers, a database copy or a CDN? Why?',
  };
}
