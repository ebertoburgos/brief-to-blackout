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
          Every client needs a different system. Find out what they need, design the architecture, then keep it alive when real traffic hits.
        </p>
        <nav aria-label="Main menu">
          <button type="button" className="primary" onClick={onCampaign}>
            <strong>{started ? 'Continue' : 'Start game'}</strong>
            <small>Take on a client, and grow their system level by level</small>
          </button>
          <button type="button" onClick={onSurprise}>
            <strong>Surprise run</strong>
            <small>Skip the client, and face the problems in an order you cannot learn by heart</small>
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
  {
    icon: 'viewers',
    name: 'Understand the requirements',
    text: 'Ask the client what the system must do (functional requirements) and how well it must do it, such as speed, reliability and cost (non-functional requirements). Then work out the load, and what could go wrong.',
  },
  {
    icon: 'app',
    name: 'Build the architecture',
    text: 'Pick the components those requirements call for, such as servers, databases and monitoring. Connect them, choose their type and size, and stay inside the budget.',
  },
  {
    icon: 'monitoring',
    name: 'Run it',
    text: 'Live traffic tests your design, and things go wrong. Find the cause and fix it while the system runs.',
  },
  {
    icon: 'database',
    name: 'Debrief',
    text: 'See which requirements you met, what cost you points, and what an interviewer would ask next.',
  },
] as const;

function HowToPlay({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="How to play" onClose={onClose}>
      <p>Each scenario is a new client with a different system. The steps are always the same.</p>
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
