import { useState } from 'react';
import { Dialog } from '../ui/Dialog';
import type { Stage } from './TopBar';

/** The screens outside a level. */
export type Place = 'title' | 'scenarios' | 'map';

const cost: Record<Stage, string> = {
  Understand: 'You can leave now and go on from here later.',
  Build: 'Your design is saved, so you can go on with it later.',
  Run: 'The run is paused. If you leave now, this run does not count, but your design is saved.',
  Debrief: 'Your score is saved, so you can leave whenever you like.',
};

export function GameMenu({ stage, onGo, onRestart, onClose }: { stage: Stage; onGo: (place: Place) => void; onRestart?: () => void; onClose: () => void }) {
  const [confirming, setConfirming] = useState(false);
  return (
    <Dialog title="Game menu" className="game-menu" onClose={onClose}>
      <button type="button" className="primary" onClick={onClose}>
        {stage === 'Debrief' ? 'Back to the debrief' : 'Keep playing'}
      </button>
      <p className="muted">{cost[stage]}</p>
      <button type="button" onClick={() => onGo('map')}>
        Choose another level
      </button>
      <button type="button" onClick={() => onGo('scenarios')}>
        Choose another scenario
      </button>
      <button type="button" onClick={() => onGo('title')}>
        Quit to main menu
      </button>
      {onRestart && (
        <>
          <p className="muted">{confirming ? 'This deletes your answers and your design for this level.' : 'Or begin with an empty page:'}</p>
          <button type="button" className={confirming ? 'danger' : ''} onClick={() => (confirming ? onRestart() : setConfirming(true))}>
            {confirming ? 'Yes, start again' : 'Start this level again'}
          </button>
        </>
      )}
    </Dialog>
  );
}
