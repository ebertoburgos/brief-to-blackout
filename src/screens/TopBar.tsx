import type { ReactNode } from 'react';

const stages = ['Understand', 'Build', 'Run', 'Debrief'] as const;
export type Stage = (typeof stages)[number];

export function TopBar({ stage, onLeave, children }: { stage: Stage; onLeave: () => void; children?: ReactNode }) {
  return (
    <header className="top-bar">
      <button type="button" className="link" onClick={onLeave}>
        Levels
      </button>
      <strong>Level 1: Launch</strong>
      <ol className="stages" aria-label="Stages">
        {stages.map((name) => (
          <li key={name} aria-current={name === stage ? 'step' : undefined}>
            {name}
          </li>
        ))}
      </ol>
      <div className="top-bar-end">{children}</div>
    </header>
  );
}
