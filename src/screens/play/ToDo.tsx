import { useState } from 'react';
import type { Step } from '../../engine/level';

interface Props {
  steps: (Step & { finished: boolean })[];
  /** How to do the current step with the controls, for a new player. */
  tip: string | null;
  onHideTips: () => void;
}

/** Says what to do next, never whether the design is good. It is the only place that gives instructions while building. */
export function ToDo({ steps, tip, onHideTips }: Props) {
  const [all, setAll] = useState(false);
  const next = steps.findIndex((step) => !step.finished);
  return (
    <section className={all ? 'to-do all' : 'to-do'} aria-label="To do">
      <h2>To do now</h2>
      <ol>
        {steps.map((step, index) => (
          <li key={step.text} className={step.finished ? 'done' : index === next ? 'next' : ''}>
            <span aria-hidden="true">{step.finished ? '✓' : index === next ? '›' : '○'}</span>
            <span>
              {step.text}
              {step.finished && <span className="visually-hidden"> (done)</span>}
              {index === next && tip && (
                <span className="tip" role="status">
                  {tip}{' '}
                  <button type="button" className="link" onClick={onHideTips}>
                    Hide tips
                  </button>
                </span>
              )}
            </span>
          </li>
        ))}
      </ol>
      {/* Only in a low window, where the whole list would push the targets out of view. */}
      <button type="button" className="link more-steps" aria-expanded={all} onClick={() => setAll(!all)}>
        {all ? 'Show only this step' : `Show all ${steps.length} steps`}
      </button>
    </section>
  );
}
