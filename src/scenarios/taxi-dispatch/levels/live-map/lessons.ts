import { failedIn } from '../../../../engine/building';
import type { Design } from '../../../../engine/design';
import type { Lesson } from '../../../../engine/level';
import type { Run } from '../../../../engine/run';
import type { Score } from '../../../../engine/score';
import { pushes } from './kit';

export function mainLesson(run: Run, firstDesign: Design, score: Score): Lesson {
  const failed = failedIn(run);
  if (!pushes(firstDesign))
    return {
      missed: 'Every phone kept asking, and nearly every answer was “nothing new”.',
      explanation:
        'Asking again and again is called polling. It is simple, and good for a few users or slow news. When many people wait for something that changes all the time, keep a line open, for example with WebSockets, and send the news when there is some.',
      interview: 'When is polling the better choice, although it wastes requests?',
    };
  if (!score.requirements.back || failed('lineServer'))
    return {
      missed: 'One machine stopped, and all of its phones called back at once.',
      explanation:
        'Open lines have a memory: when a machine stops, everybody on it notices together. Let each phone wait a random moment, and longer after each try. Keep enough room on the other machines for the phones of one that is gone.',
      interview: 'You restart your connection servers for an update. How do you do that without a rush?',
    };
  if (failed('deadLines'))
    return {
      missed: 'Your machines kept lines open to phones that had left long ago.',
      explanation:
        'A phone without a connection cannot say goodbye. So send a small message now and then, called a heartbeat, and close the line when no answer comes.',
      interview: 'How long do you wait before you decide that a phone is gone? What goes wrong if that is too short?',
    };
  if (failed('stadium') || !score.requirements.speed || !score.requirements.errors || !score.requirements.map)
    return {
      missed: 'Your servers or your open lines were full when the crowd came.',
      explanation:
        'Two different things can fill up here: the work of the servers, and the number of lines. Plan both. A topic saves the servers work, because they announce a position once and do not have to know which machine has the rider.',
      interview: 'What limits a server that keeps lines open: its processor, its memory, or something else?',
    };
  if (failed('stalker'))
    return {
      missed: 'Riders could follow a driver after the ride.',
      explanation:
        'Where somebody is belongs to the most private things you store. Check on the server, for every message, if this person may see this taxi now. Hiding it in the app is not enough.',
      interview: 'Which data in your system would hurt a real person if a stranger saw it?',
    };
  if (failed('jumps'))
    return {
      missed: 'Old positions replaced newer ones.',
      explanation: 'Messages that travel by different routes can overtake each other. Give each one a time or a number, and let the phone ignore anything older than what it shows.',
      interview: 'Where in your design can two messages change places?',
    };
  if (failed('allTaxis'))
    return {
      missed: 'A careless release asked for 6,000 taxis to show one.',
      explanation:
        'It worked well on the developer’s phone, with ten taxis. Test new code with real amounts of data, release it to a few people first, and watch how many requests each user makes.',
      interview: 'How would you notice that a new version asks for a hundred times more data?',
    };
  return {
    missed: 'Nothing. You handled all three problems.',
    explanation:
      'News goes to the phones only when there is some. Lines that break come back calmly, and lines to nobody are closed. All of this still serves one city. The next level has fifty.',
    interview: 'A million people have your map open. Which part of this design breaks first?',
  };
}
