import { useState } from 'react';
import { Dialog } from '../../components/Dialog';
import { Icon } from '../../components/Icon';
import type { Progress } from '../../storage/progress';
import { Skyline } from './Skyline';
import './title.css';

interface Props {
  progress: Progress;
  onCampaign: () => void;
  onSurprise: () => void;
  onChange: (change: Partial<Progress>) => void;
}

export function Title({ progress, onCampaign, onSurprise, onChange }: Props) {
  const [open, setOpen] = useState<'how' | 'options' | null>(null);
  const started = progress.levelOne.length > 0;

  return (
    <main className="title-screen">
      <div className="title-menu">
        <h1>
          Brief <span>to</span> Blackout
        </h1>
        <p className="pitch">
          A client has an idea for a video app. Find out what they need, design the system, then keep it alive when real traffic hits.
        </p>
        <nav aria-label="Main menu">
          <button type="button" className="primary" onClick={onCampaign}>
            <strong>{started ? 'Continue' : 'Start game'}</strong>
            <small>Grow one app from 100 viewers to millions, over 11 levels</small>
          </button>
          <button type="button" onClick={onSurprise}>
            <strong>Surprise run</strong>
            <small>Skip the client. Problems arrive in an order you cannot learn by heart</small>
          </button>
          <button type="button" className="small" onClick={() => setOpen('how')}>
            How to play
          </button>
          <button type="button" className="small" onClick={() => setOpen('options')}>
            Options
          </button>
        </nav>
      </div>
      <Skyline />
      {open === 'how' && <HowToPlay onClose={() => setOpen(null)} />}
      {open === 'options' && <Options progress={progress} onChange={onChange} onClose={() => setOpen(null)} />}
    </main>
  );
}

const steps = [
  { icon: 'viewers', name: 'Understand', text: 'Ask the client questions, and work out how much traffic will come.' },
  { icon: 'app', name: 'Build', text: 'Drag components onto the board, connect them, and stay inside the budget.' },
  { icon: 'monitoring', name: 'Run', text: 'Watch live traffic for four minutes. Find what breaks, and fix it while it runs.' },
  { icon: 'database', name: 'Debrief', text: 'See what earned points, what cost points, and what an interviewer would ask you.' },
] as const;

function HowToPlay({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="How to play" onClose={onClose}>
      <ol className="how">
        {steps.map((step) => (
          <li key={step.name}>
            <Icon name={step.icon} size={28} />
            <span>
              <strong>{step.name}</strong>
              {step.text}
            </span>
          </li>
        ))}
      </ol>
      <p>You pass a level with 400 of 800 points. Three stars need 700.</p>
      <footer>
        <button type="button" className="primary" onClick={onClose}>
          Got it
        </button>
      </footer>
    </Dialog>
  );
}

function Options({ progress, onChange, onClose }: Pick<Props, 'progress' | 'onChange'> & { onClose: () => void }) {
  const [confirming, setConfirming] = useState(false);
  return (
    <Dialog title="Options" onClose={onClose}>
      <label className="option-row">
        <span>
          <strong>Pause when something goes wrong</strong>
          <small>The run stops once for each new problem, so you have time to think</small>
        </span>
        <input
          type="checkbox"
          checked={progress.pauseOnProblem}
          onChange={(event) => onChange({ pauseOnProblem: event.target.checked })}
        />
      </label>
      <label className="option-row">
        <span>
          <strong>Show the guide</strong>
          <small>Short tips that point at the next step while you build</small>
        </span>
        <input type="checkbox" checked={!progress.guideDone} onChange={(event) => onChange({ guideDone: !event.target.checked })} />
      </label>
      <div className="option-row">
        <span>
          <strong>Your progress</strong>
          <small>
            {confirming
              ? 'This deletes every score and star. You cannot undo it.'
              : `${progress.levelOne.length} ${progress.levelOne.length === 1 ? 'run' : 'runs'} saved in this browser`}
          </small>
        </span>
        {confirming ? (
          <span className="confirm">
            <button type="button" onClick={() => setConfirming(false)}>
              Keep it
            </button>
            <button
              type="button"
              className="danger"
              onClick={() => {
                onChange({ levelOne: [] });
                setConfirming(false);
              }}
            >
              Delete it
            </button>
          </span>
        ) : (
          <button type="button" disabled={progress.levelOne.length === 0} onClick={() => setConfirming(true)}>
            Delete progress
          </button>
        )}
      </div>
      <footer>
        <button type="button" className="primary" onClick={onClose}>
          Done
        </button>
      </footer>
    </Dialog>
  );
}
