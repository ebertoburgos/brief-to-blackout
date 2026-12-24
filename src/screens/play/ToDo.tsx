import type { Design } from '../../engine/design';
import { useLevel } from '../open-level';

/** Says what to do next, never whether the design is good. */
export function ToDo({ design, opened }: { design: Design; opened: ReadonlySet<string> }) {
  const steps = useLevel().toDo.map(({ text, done }) => ({ text, done: done(design, opened) }));
  const next = steps.findIndex((step) => !step.done);
  return (
    <section className="to-do" aria-label="To do">
      <h2>To do now</h2>
      <ol>
        {steps.map((step, index) => (
          <li key={step.text} className={step.done ? 'done' : index === next ? 'next' : ''}>
            <span aria-hidden="true">{step.done ? '✓' : index === next ? '›' : '○'}</span>
            <span>
              {step.text}
              {step.done && <span className="visually-hidden"> (done)</span>}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
