import type { ReactNode } from 'react';
import { StatusMark, type Status } from '../components/Icon';
import type { TargetId } from '../levels/level-1';
import { levelOne } from '../levels/level-1';

export interface Reading {
  text: string;
  status: Status;
}

interface Props {
  known: TargetId[];
  estimate: number | null;
  readings?: Record<TargetId, Reading>;
  children?: ReactNode;
}

export function Targets({ known, estimate, readings, children }: Props) {
  const hidden = levelOne.targets.filter((target) => !known.includes(target.id)).length;
  return (
    <aside className="targets" aria-label="Your targets">
      <h2>Your targets</h2>
      <dl>
        <div>
          <dt>Traffic you estimated</dt>
          <dd>{estimate === null ? 'Not estimated yet' : `${estimate.toLocaleString('en')} per second`}</dd>
        </div>
        {levelOne.targets
          .filter((target) => known.includes(target.id))
          .map((target) => (
            <div key={target.id}>
              <dt>{target.name}</dt>
              <dd>
                {target.value}
                {readings && <small>{readings[target.id].text}</small>}
              </dd>
              {readings && <StatusMark status={readings[target.id].status} />}
            </div>
          ))}
      </dl>
      {hidden > 0 && <p className="muted">There may be more that nobody has told you.</p>}
      {children}
    </aside>
  );
}
