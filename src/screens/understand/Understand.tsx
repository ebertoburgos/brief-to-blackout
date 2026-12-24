import { useState } from 'react';
import { levelOne, type TargetId } from '../../levels/level-1';
import { Targets } from '../Targets';
import { TopBar } from '../TopBar';
import './understand.css';

export interface Brief {
  asked: string[];
  estimate: number | null;
  risks: string[];
}
export const emptyBrief: Brief = { asked: [], estimate: null, risks: [] };

export function knownTargets(brief: Brief): TargetId[] {
  const asked = levelOne.questions.filter((question) => brief.asked.includes(question.id));
  return levelOne.targets
    .filter((target) => target.known || asked.some((question) => question.reveals === target.id))
    .map((target) => target.id);
}

const steps = ['Ask', 'Estimate traffic', 'Pick risks'];

interface Props {
  brief: Brief;
  onChange: (brief: Brief) => void;
  onDone: () => void;
  onLeave: () => void;
}

export function Understand({ brief, onChange, onDone, onLeave }: Props) {
  const [step, setStep] = useState(0);
  const [typed, setTyped] = useState(brief.estimate?.toString() ?? '');
  const questionsLeft = levelOne.questionLimit - brief.asked.length;
  const estimate = Number(typed);
  const validEstimate = typed.trim() !== '' && Number.isFinite(estimate) && estimate > 0;

  const toggleRisk = (id: string) =>
    onChange({
      ...brief,
      risks: brief.risks.includes(id) ? brief.risks.filter((risk) => risk !== id) : [...brief.risks, id],
    });

  return (
    <div className="screen">
      <TopBar stage="Understand" onLeave={onLeave}>
        <span>Budget ${levelOne.budget.toFixed(2)} per hour</span>
      </TopBar>
      <Targets known={knownTargets(brief)} estimate={brief.estimate} />
      <main className="understand">
        <ol className="steps">
          {steps.map((name, index) => (
            <li key={name}>
              <button
                type="button"
                aria-current={index === step ? 'step' : undefined}
                disabled={index > step}
                onClick={() => setStep(index)}
              >
                {index + 1} {name}
              </button>
            </li>
          ))}
        </ol>

        {step === 0 && (
          <>
            <div className="chat" aria-live="polite">
              <p className="client">{levelOne.request}</p>
              {brief.asked.map((id) => {
                const question = levelOne.questions.find((candidate) => candidate.id === id)!;
                return (
                  <div key={id}>
                    <p className="you">{question.text}</p>
                    <p className="client">{question.answer}</p>
                  </div>
                );
              })}
            </div>
            <div className="ask">
              <h2>
                Ask a question{' '}
                <span className="count">
                  {questionsLeft} of {levelOne.questionLimit} left
                </span>
              </h2>
              <div className="choices">
                {levelOne.questions
                  .filter((question) => !brief.asked.includes(question.id))
                  .map((question) => (
                    <button
                      key={question.id}
                      type="button"
                      disabled={questionsLeft === 0}
                      onClick={() => onChange({ ...brief, asked: [...brief.asked, question.id] })}
                    >
                      {question.text}
                    </button>
                  ))}
              </div>
              <button type="button" className="primary" onClick={() => setStep(1)}>
                Next: estimate
              </button>
            </div>
          </>
        )}

        {step === 1 && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (!validEstimate) return;
              onChange({ ...brief, estimate });
              setStep(2);
            }}
          >
            <h2>How many requests per second at the peak?</h2>
            <p>{levelOne.estimate.fact}</p>
            <label>
              Requests per second
              <input type="number" min="1" autoFocus value={typed} onChange={(event) => setTyped(event.target.value)} />
            </label>
            <p className="muted">You find out how close you were after the run.</p>
            <button type="submit" className="primary" disabled={!validEstimate}>
              Next: risks
            </button>
          </form>
        )}

        {step === 2 && (
          <div>
            <h2>
              What do you expect to go wrong?{' '}
              <span className="count">
                {brief.risks.length} of {levelOne.riskLimit} picked
              </span>
            </h2>
            <p>This earns no points. The debrief shows which ones you saw coming.</p>
            <div className="choices">
              {levelOne.risks.map((risk) => {
                const picked = brief.risks.includes(risk.id);
                return (
                  <button
                    key={risk.id}
                    type="button"
                    aria-pressed={picked}
                    disabled={!picked && brief.risks.length === levelOne.riskLimit}
                    onClick={() => toggleRisk(risk.id)}
                  >
                    {risk.text}
                  </button>
                );
              })}
            </div>
            <button type="button" className="primary" onClick={onDone}>
              Start building
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
