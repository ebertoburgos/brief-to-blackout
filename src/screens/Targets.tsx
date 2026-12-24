import type { ReactNode } from 'react';
import { StatusMark, type Status } from '../components/Icon';
import { levelOne, type TargetId } from '../scenarios/video-streaming/levels/launch';

export interface Reading {
  text: string;
  status: Status;
}

interface Props {
  known: TargetId[];
  estimate: number | null;
  readings?: Record<TargetId, Reading>;
  onOpenBrief?: () => void;
  children?: ReactNode;
}

export function Targets({ known, estimate, readings, onOpenBrief, children }: Props) {
  const hidden = levelOne.targets.filter((target) => !known.includes(target.id)).length;
  return (
    <aside className="targets" aria-label="Your mission">
      <section className="mission">
        <h2>Your mission</h2>
        <p>{levelOne.mission}</p>
        {onOpenBrief && (
          <button type="button" className="link" onClick={onOpenBrief}>
            Read the brief again
          </button>
        )}
      </section>
      {children}
      <h2>Targets to keep</h2>
      <dl>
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
        <div>
          <dt>Traffic at the peak</dt>
          <dd>{estimate === null ? 'Not worked out yet' : `${estimate} requests per second`}</dd>
        </div>
      </dl>
      {hidden > 0 && <p className="muted">There may be more that nobody has told you.</p>}
    </aside>
  );
}
