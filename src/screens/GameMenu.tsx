import { Dialog } from '../components/Dialog';
import type { Stage } from './TopBar';

/** The screens outside a level. */
export type Place = 'title' | 'scenarios' | 'map';

const cost: Record<Stage, string> = {
  Understand: 'If you leave now, this level starts from the beginning next time.',
  Build: 'If you leave now, you lose this design.',
  Run: 'The run is paused. If you leave now, it does not count and you lose this design.',
  Debrief: 'Your score is saved, so you can leave whenever you like.',
};

export function GameMenu({ stage, onGo, onClose }: { stage: Stage; onGo: (place: Place) => void; onClose: () => void }) {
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
    </Dialog>
  );
}
