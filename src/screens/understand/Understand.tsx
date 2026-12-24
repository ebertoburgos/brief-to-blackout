import { useState } from 'react';
import { levelOne, type TargetId } from '../../scenarios/video-streaming/levels/launch';
import { Targets } from '../Targets';
import type { Place } from '../GameMenu';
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
  onGo: (place: Place) => void;
}

export function Understand({ brief, onChange, onDone, onGo }: Props) {
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState<number | null>(brief.estimate);
  const questionsLeft = levelOne.questionLimit - brief.asked.length;
  const { viewers, secondsBetweenRequests, answer, options } = levelOne.estimate;
  const feedback = options.find((option) => option.value === picked)?.feedback;

  const toggleRisk = (id: string) =>
    onChange({
      ...brief,
      risks: brief.risks.includes(id) ? brief.risks.filter((risk) => risk !== id) : [...brief.risks, id],
    });

  return (
    <div className="screen">
      <TopBar stage="Understand" onGo={onGo}>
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
          <div>
            <h2>How busy will your server be?</h2>
            <p>
              Every time someone opens a page or the app saves where they stopped, your server gets a <strong>request</strong>. You need to
              know how many arrive each second, so you can pick components that are big enough.
            </p>
            <div className="sum" aria-hidden="true">
              <div>
                <strong>{viewers}</strong> people watching
              </div>
              <span>each sends one request every</span>
              <div>
                <strong>{secondsBetweenRequests}</strong> seconds
              </div>
              <span>so the server gets</span>
              <div className="answer">
                <strong>{picked === answer ? answer : '?'}</strong> requests per second
              </div>
            </div>
            <p className="muted">A smaller example: 10 people, each sending one request every 5 seconds, make 2 requests per second.</p>
            <div className="choices" role="group" aria-label="Requests per second">
              {options.map(({ value }) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={picked === value}
                  onClick={() => {
                    setPicked(value);
                    if (value === answer) onChange({ ...brief, estimate: value });
                  }}
                >
                  {value} per second
                </button>
              ))}
            </div>
            <p className="feedback" role="status">
              {feedback}
            </p>
            <button type="button" className="primary" disabled={picked !== answer} onClick={() => setStep(2)}>
              Next: risks
            </button>
          </div>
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
            <div className="choices ticked">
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
