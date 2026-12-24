import { useState } from 'react';
import type { Field } from '../../engine/component';
import { Dialog } from '../../ui/Dialog';

export interface Need {
  name: string;
  text: string;
}

interface Props {
  field: Extract<Field, { type: 'compare' }>;
  /** What is being chosen, such as "database". */
  name: string;
  current: string | number | null;
  running: boolean;
  /** What the choice has to be good at. */
  needs: Need[];
  onChoose: (value: string | number) => void;
  onClose: () => void;
}

export function CompareDialog({ field, name, current, running, needs, onChoose, onClose }: Props) {
  const [picked, setPicked] = useState(current);

  return (
    <Dialog title={field.title} className="chooser" onClose={onClose}>
      <div className="chooser-body">
        <section>
          <h3>What this data has to do</h3>
          <dl>
            {needs.map((need) => (
              <div key={need.name}>
                <dt>{need.name}</dt>
                <dd>{need.text}</dd>
              </div>
            ))}
          </dl>
        </section>
        {field.choices.map(({ value, name: title, goodAt, strugglesWith, note }) => (
          <button key={value} type="button" className="option" aria-pressed={picked === value} onClick={() => setPicked(value)}>
            <strong>{title}</strong>
            <span className="good">Good at</span>
            {goodAt}
            <span className="struggles">Struggles with</span>
            {strugglesWith}
            <small>{note}</small>
          </button>
        ))}
      </div>
      <footer>
        <p className="muted">
          {running ? `Moving to another type takes ${field.seconds} seconds.` : 'You can pick any of them. The run shows whether it copes.'}
        </p>
        <button type="button" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="primary" disabled={picked === null} onClick={() => picked !== null && onChoose(picked)}>
          Use this {name}
        </button>
      </footer>
    </Dialog>
  );
}
