import type { Design } from '../design/design';
import { Simulation, type Breach } from './simulation';

export type Requirement = 'errors' | 'speed' | 'kept' | 'search';

/**
 * Runs the first design on its own, with peak traffic and one restart but no other trouble. This decides
 * which requirements it met, whatever the player changed later.
 */
export function judgeRequirements(design: Design): Record<Requirement, boolean> {
  const simulation = new Simulation(design, { code: 'JUDGE', duration: 100, events: [{ kind: 'restart', at: 50 }] });
  // A design without monitoring behaves the same, so the judge does not need to watch anything.
  let lost = false;
  const broken: Record<Breach, number> = { errors: 0, speed: 0, search: 0 };
  while (!simulation.finished) {
    simulation.step();
    if (simulation.dataLost) lost = true;
    if (simulation.tick % 10 === 0 && !lost) for (const breach of simulation.seconds.at(-1)!.breaches) broken[breach]++;
  }
  const met = (breach: Breach) => broken[breach] <= 2;
  return { errors: met('errors'), speed: met('speed'), kept: !lost, search: met('search') };
}
