import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from '../ui/Icon';
import { GameMenu, type Place } from './GameMenu';
import { useOpenLevel } from './open-level';

const stages = ['Understand', 'Build', 'Run', 'Debrief'] as const;
export type Stage = (typeof stages)[number];

interface Props {
  stage: Stage;
  onGo: (place: Place) => void;
  /** Starts the level from the beginning. Missing when it is already over. */
  onRestart?: () => void;
  /** Called when the game menu opens or closes, so a run can wait. */
  onMenu?: (open: boolean) => void;
  /** Goes up by one each time the player presses Back, so the menu can say what happens to the run. */
  leaveRequests?: number;
  children?: ReactNode;
}

export function TopBar({ stage, onGo, onRestart, onMenu, leaveRequests = 0, children }: Props) {
  const { info } = useOpenLevel();
  const [menuOpen, setMenuOpen] = useState(false);
  const showMenu = (open: boolean) => {
    setMenuOpen(open);
    onMenu?.(open);
  };
  const answered = useRef(leaveRequests);
  useEffect(() => {
    if (answered.current === leaveRequests) return;
    answered.current = leaveRequests;
    setMenuOpen(true);
    onMenu?.(true);
  }, [leaveRequests, onMenu]);

  return (
    <header className="top-bar">
      <button type="button" className="menu-button" onClick={() => showMenu(true)}>
        <Icon name="menu" size={16} /> <span>Menu</span>
      </button>
      <strong>
        Level {info.number}: {info.name}
      </strong>
      <ol className="stages" aria-label="Stages">
        {stages.map((name, index) => (
          <li key={name} className={index < stages.indexOf(stage) ? 'done' : ''} aria-current={name === stage ? 'step' : undefined}>
            <span aria-hidden="true">{index < stages.indexOf(stage) ? '✓' : ''}</span>
            {name}
          </li>
        ))}
      </ol>
      <div className="top-bar-end">{children}</div>
      {menuOpen && <GameMenu stage={stage} onGo={onGo} onRestart={onRestart} onClose={() => showMenu(false)} />}
    </header>
  );
}
