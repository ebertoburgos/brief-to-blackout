import { connected, has, type Design } from '../../design/design';

/** Says what to do next, never whether the design is good. */
export function ToDo({ design, openedServer }: { design: Design; openedServer: boolean }) {
  const steps = [
    { text: 'Connect the viewers to an app server', done: connected(design, 'viewers', 'app') },
    { text: 'Open the server and decide where videos and accounts are kept', done: openedServer },
    { text: 'Add monitoring, so you can see what happens', done: has(design, 'monitoring') },
    { text: 'Check your design against the targets, then press Run', done: false },
  ];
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
