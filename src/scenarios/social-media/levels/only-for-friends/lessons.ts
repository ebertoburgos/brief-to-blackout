import { failedIn } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { checksEachTime, usesCache, usesSearch } from './kit';

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const failed = failedIn(run);
  if (!score.requirements.gone)
    return {
      missed: 'Deleted things lived on in a copy.',
      explanation:
        'Copies make a system quick, and each copy has to hear about deletions: feeds, search, and photos around the world. Send every change of the database to all of them, and write down which places have copies.',
      interview: 'Somebody asks you to delete all their data. In how many places is it?',
    };
  if (failed('sharedAddress') || !score.requirements.private)
    return {
      missed: 'Whoever had the address of a private photo could open it.',
      explanation:
        'An address that is hard to guess is not a lock, because people pass it on. Sign it: the address carries the time when it ends, and a proof that you made it. After a minute, it is worth nothing.',
      interview: 'Somebody posts a link to a private file on a forum. What happens when a stranger opens it?',
    };
  if (!score.requirements.block)
    return {
      missed: 'A blocked person could still read what was in their feed.',
      explanation:
        'If you check who may see a post when it is written, every later change has to be repaired in all feeds. Check when somebody reads, or let a block remove posts from feeds at once. Rules about safety cannot wait for tomorrow.',
      interview: 'A permission is taken away. How long until every part of your system knows?',
    };
  if (!usesSearch(firstDesign))
    return {
      missed: 'The database looked for words in every post.',
      explanation: 'A search index is sorted by words, so it finds posts at once. It is another copy, so it needs a change feed to stay correct.',
      interview: 'Why is a search index usually not the only place where data is kept?',
    };
  if (checksEachTime(firstDesign) && !usesCache(firstDesign))
    return {
      missed: 'Every feed asked the database who knows whom.',
      explanation:
        'Checking at the moment of reading is the safest way, and it is a great deal of work. Friends rarely change, so keep that list in a cache, and replace it as soon as it does change.',
      interview: 'Which answers may come from a cache when it is about permissions, and how old may they be?',
    };
  if (failed('wrongAudience'))
    return {
      missed: 'A careless release showed private posts to everybody.',
      explanation:
        'When private things are public, stop it first and repair it later. Then add a test in which a stranger tries to open a private post, and must fail. Code that looks useless is sometimes the lock on the door.',
      interview: 'Which test would have stopped this release?',
    };
  if (failed('feedStops'))
    return {
      missed: 'The change feed stopped, and nobody noticed that deleted posts came back.',
      explanation: 'A copy that no longer hears about changes does not fail. It is simply wrong. Watch how far it is behind, and let it continue from where it stopped.',
      interview: 'How do you notice that a copy has stopped following?',
    };
  if (failed('bigCleanUp') || failed('scraper'))
    return {
      missed: 'One account kept the whole system busy.',
      explanation:
        'Most limits are made for normal people. Ask what happens if one account deletes two million posts, or reads all profiles. Do large work in small steps, and slow down whoever is far too fast.',
      interview: 'What is the most that one account can ask of your system in a minute?',
    };
  return {
    missed: 'Nothing. What is private stayed private, and what is gone is gone.',
    explanation:
      'You found every copy, and made sure that it hears about changes. Next, people do not want to share something with all friends, but to talk to one of them.',
    interview: 'Is it better to check a permission when something is written or when it is read?',
  };
}
