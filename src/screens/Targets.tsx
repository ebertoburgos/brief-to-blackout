import type { ReactNode } from 'react';
import type { Target } from '../engine/level';
import type { Reading } from '../engine/signal';
import { StatusMark } from '../ui/Icon';
import { useLevel } from './open-level';

interface Props {
  /** The ids of the targets the player knows about. */
  known: string[];
  estimate: number | null;
  /** What monitoring says about a target, during a run. */
  read?: (target: Target) => Reading;
  onOpenBrief?: () => void;
  children?: ReactNode;
}

export function Targets({ known, estimate, read, onOpenBrief, children }: Props) {
  const level = useLevel();
  const shown = level.targets.filter((target) => known.includes(target.id));
  return (
    <aside className="targets" aria-label="Your mission">
      <section className="mission">
        <h2>Your mission</h2>
        <p>{level.mission}</p>
        {onOpenBrief && (
          <button type="button" className="link" onClick={onOpenBrief}>
            Read the brief again
          </button>
        )}
      </section>
      {children}
      <h2>Targets to keep</h2>
      <dl>
        {shown.map((target) => {
          const reading = read?.(target);
          return (
            <div key={target.id}>
              <dt>{target.name}</dt>
              <dd>
                {target.value}
                {reading && <small>{reading.text}</small>}
              </dd>
              {reading && <StatusMark status={reading.status} />}
            </div>
          );
        })}
        <div>
          <dt>{level.estimate.target}</dt>
          <dd>{estimate === null ? 'Not worked out yet' : `${estimate.toLocaleString('en')} ${level.estimate.result.name}`}</dd>
        </div>
      </dl>
      {shown.length < level.targets.length && <p className="muted">There may be more that nobody has told you.</p>}
    </aside>
  );
}
