import { Fragment, useState } from 'react';
import type { Level } from '../../engine/level';
import { Backdrop } from '../../ui/Backdrop';
import { useNarrow } from '../../ui/device';
import { Emphasis } from '../../ui/Emphasis';
import { Targets } from '../Targets';
import type { Place } from '../GameMenu';
import { useLevel } from '../open-level';
import { TopBar } from '../TopBar';
import './understand.css';

export interface Brief {
  asked: string[];
  estimate: number | null;
  risks: string[];
  /** A surprise run has no client, so the player could not name any risks. */
  skipped?: boolean;
}
export const emptyBrief: Brief = { asked: [], estimate: null, risks: [] };

export function knownTargets(level: Level, brief: Brief): string[] {
  const asked = level.questions.filter((question) => brief.asked.includes(question.id));
  return level.targets.filter((target) => target.known || asked.some((question) => question.reveals === target.id)).map((target) => target.id);
}

const steps = ['Ask', 'Estimate traffic', 'Pick risks'];

interface Props {
  brief: Brief;
  onChange: (brief: Brief) => void;
  onDone: () => void;
  onGo: (place: Place) => void;
  onRestart: () => void;
}

export function Understand({ brief, onChange, onDone, onGo, onRestart }: Props) {
  const level = useLevel();
  const narrow = useNarrow();
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState<number | null>(brief.estimate);
  const questionsLeft = level.questionLimit - brief.asked.length;
  const { question: sum, intro, given, result, example, unit, answer, options } = level.estimate;
  const feedback = options.find((option) => option.value === picked)?.feedback;

  const known = knownTargets(level, brief);
  const targets = <Targets known={known} estimate={brief.estimate} />;

  const toggleRisk = (id: string) =>
    onChange({
      ...brief,
      risks: brief.risks.includes(id) ? brief.risks.filter((risk) => risk !== id) : [...brief.risks, id],
    });

  return (
    <div className="screen understand-screen">
      <Backdrop mood="calm" />
      <TopBar stage="Understand" onGo={onGo} onRestart={onRestart}>
        <span>Budget ${level.budget.toFixed(2)} per hour</span>
      </TopBar>
      {narrow ? (
        <details className="phone-mission">
          <summary>
            <strong>{level.mission}</strong>
            <span className="muted">
              {known.length} {known.length === 1 ? 'target' : 'targets'} known
            </span>
          </summary>
          {targets}
        </details>
      ) : (
        targets
      )}
      <main className="understand">
        <div className="understand-panel">
          <ol className="steps">
            {steps.map((name, index) => (
              <li key={name}>
                <button type="button" aria-current={index === step ? 'step' : undefined} disabled={index > step} onClick={() => setStep(index)}>
                  {index + 1} {name}
                </button>
              </li>
            ))}
          </ol>

          <div className="step-body" key={step}>
            {step === 0 && (
              <>
                <div className="chat" aria-live="polite">
                  <p className="client">{level.request}</p>
                  {brief.asked.map((id) => {
                    const question = level.questions.find((candidate) => candidate.id === id)!;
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
                      {questionsLeft} of {level.questionLimit} left
                    </span>
                  </h2>
                  <div className="choices">
                    {level.questions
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
                </div>
              </>
            )}

            {step === 1 && (
              <div>
                <h2>{sum}</h2>
                <p>
                  <Emphasis text={intro} />
                </p>
                <div className="sum" aria-hidden="true">
                  {given.map(({ lead, value, name }) => (
                    <Fragment key={`${value} ${name}`}>
                      {lead && <span>{lead}</span>}
                      <div>
                        <strong>{value}</strong> {name}
                      </div>
                    </Fragment>
                  ))}
                  <span>{result.lead}</span>
                  <div className="answer">
                    <strong>{picked === answer ? answer.toLocaleString('en') : '?'}</strong> {result.name}
                  </div>
                </div>
                <p className="muted">{example}</p>
                <div className="choices" role="group" aria-label={sum}>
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
                      {value.toLocaleString('en')} {unit}
                    </button>
                  ))}
                </div>
                <p className="feedback" role="status">
                  {feedback}
                </p>
              </div>
            )}

            {step === 2 && (
              <div>
                <h2>
                  What do you expect to go wrong?{' '}
                  <span className="count">
                    {brief.risks.length} of {level.riskLimit} picked
                  </span>
                </h2>
                <p>This earns no points. The debrief shows which ones you saw coming.</p>
                <div className="choices ticked">
                  {level.risks.map((risk) => {
                    const picked = brief.risks.includes(risk.id);
                    return (
                      <button
                        key={risk.id}
                        type="button"
                        aria-pressed={picked}
                        disabled={!picked && brief.risks.length === level.riskLimit}
                        onClick={() => toggleRisk(risk.id)}
                      >
                        {risk.text}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
          <footer>
            {step === 0 && (
              <>
                <button type="button" className={brief.asked.length > 0 ? 'primary' : ''} onClick={() => setStep(1)}>
                  {brief.asked.length > 0 ? 'Next: estimate' : 'Skip the questions'}
                </button>
                {brief.asked.length === 0 && <span className="muted">What you never ask about still counts.</span>}
              </>
            )}
            {step === 1 && (
              <>
                <button type="button" className="primary" disabled={picked !== answer} onClick={() => setStep(2)}>
                  Next: risks
                </button>
                {picked !== answer && <span className="muted">Pick the right answer to go on.</span>}
              </>
            )}
            {step === 2 && (
              <button type="button" className="primary" onClick={onDone}>
                Start building
              </button>
            )}
          </footer>
        </div>
      </main>
    </div>
  );
}
