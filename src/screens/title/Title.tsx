import { useState } from 'react';
import { Backdrop } from '../../ui/Backdrop';
import { Dialog } from '../../ui/Dialog';
import { Icon } from '../../ui/Icon';
import { isSurprise, type NextUp } from './next-up';
import { countAttempts, type Progress, type Settings } from '../../storage/progress';
import { Skyline } from './Skyline';
import './title.css';

interface Props {
  progress: Progress;
  /** The level that Continue opens, if the player has started something. */
  next?: NextUp;
  /** Whether a level has been passed, so that there is something to replay. */
  canSurprise: boolean;
  onContinue: (next: NextUp) => void;
  onStart: () => void;
  onSurprise: () => void;
  onChange: (change: Partial<Settings>) => void;
  onClear: () => void;
}

export function Title({ progress, next, canSurprise, onContinue, onStart, onSurprise, onChange, onClear }: Props) {
  const [open, setOpen] = useState<'how' | 'options' | null>(null);

  return (
    <main className="title-screen">
      <Backdrop mood="calm" />
      <div className="title-menu">
        <h1>
          Brief <span>to</span> Blackout
        </h1>
        <p className="pitch">
          Every client needs a different system. Find out what they need, design the architecture, then keep it alive when real traffic hits.
        </p>
        <nav aria-label="Main menu">
          {next && (
            <button type="button" className="primary" onClick={() => onContinue(next)}>
              <strong>Continue</strong>
              <small>
                {next.scenario.name}, level {next.info.number}: {next.info.name}
                {isSurprise(next) && ' (surprise run)'}
              </small>
            </button>
          )}
          <button type="button" className={next ? '' : 'primary'} onClick={onStart}>
            <strong>{next ? 'Choose a scenario' : 'Start game'}</strong>
            <small>{next ? 'Go to any client and any level' : 'Choose a client, then grow their system level by level'}</small>
          </button>
          {canSurprise && (
            <button type="button" onClick={onSurprise}>
              <strong>Surprise run</strong>
              <small>Replay a level you passed, with problems in a new order</small>
            </button>
          )}
          <button type="button" className="small" onClick={() => setOpen('how')}>
            How to play
          </button>
          <button type="button" className="small" onClick={() => setOpen('options')}>
            Options
          </button>
        </nav>
        <p className="needs-room">You design on a wide board, so please play on a laptop or a larger screen.</p>
      </div>
      <Skyline />
      {open === 'how' && <HowToPlay onClose={() => setOpen(null)} />}
      {open === 'options' && <Options progress={progress} onChange={onChange} onClear={onClear} onClose={() => setOpen(null)} />}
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
      <p>You pass a level with half of its points, and the hardest levels ask for more. The more points you earn, the more stars you get.</p>
      <footer>
        <button type="button" className="primary" onClick={onClose}>
          Got it
        </button>
      </footer>
    </Dialog>
  );
}

function Options({ progress, onChange, onClear, onClose }: Pick<Props, 'progress' | 'onChange' | 'onClear'> & { onClose: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const runs = countAttempts(progress);
  const { settings } = progress;
  return (
    <Dialog title="Options" onClose={onClose}>
      <label className="option-row">
        <span>
          <strong>Pause when something goes wrong</strong>
          <small>The run stops once for each new problem, so you have time to think</small>
        </span>
        <input
          type="checkbox"
          checked={settings.pauseOnProblem}
          onChange={(event) => onChange({ pauseOnProblem: event.target.checked })}
        />
      </label>
      <label className="option-row">
        <span>
          <strong>Show the guide</strong>
          <small>Short tips that point at the next step while you build</small>
        </span>
        <input type="checkbox" checked={!settings.guideDone} onChange={(event) => onChange({ guideDone: !event.target.checked })} />
      </label>
      <div className="option-row">
        <span>
          <strong>Your progress</strong>
          <small>
            {confirming
              ? 'This deletes every score and star. You cannot undo it.'
              : `${runs} ${runs === 1 ? 'run' : 'runs'} saved in this browser`}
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
                onClear();
                setConfirming(false);
              }}
            >
              Delete it
            </button>
          </span>
        ) : (
          <button type="button" disabled={runs === 0} onClick={() => setConfirming(true)}>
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
