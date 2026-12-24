import type { Size } from '../../../../components/server';
import { configure, connect, place, startDesign } from '../../../../engine/design';
import { answer, type Examples } from '../../../../engine/examples';
import { kit } from '../../kit';

const at = { x: 0, y: 0 };

function shop(size: Size) {
  let design = place(kit, startDesign(kit), 'app', at);
  design = connect(kit, design, 'visitors', 'app');
  design = configure(design, 'app', { size });
  design = place(kit, design, 'monitoring', at);
  return configure(design, 'monitoring', { signals: ['speed', 'serverLoad'] });
}

/** The tests play these designs, to check that the level is fair. */
export default {
  wins: [
    // `answer` applies the first fix that is offered for a problem.
    { name: 'a medium server with a waiting room', design: shop('M'), play: answer('rush') },
    {
      name: 'a medium server that grows in time',
      design: shop('M'),
      play: () => (run) => {
        if (run.problems.length > 0 && run.pending.length === 0) run.request(configure(run.target, 'app', { size: 'L' }));
      },
    },
  ],
  fails: [{ name: 'a small server', design: shop('S') }],
} satisfies Examples;
