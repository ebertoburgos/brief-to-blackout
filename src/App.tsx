import { useCallback, useState } from 'react';
import { emptyDesign, type Design } from './design/design';
import { levelOne } from './levels/level-1';
import { scoreRun, type Score } from './scoring/score';
import { Debrief } from './screens/debrief/Debrief';
import { LevelMap } from './screens/level-map/LevelMap';
import { Play, type FinishedRun } from './screens/play/Play';
import { Scenarios } from './screens/scenarios/Scenarios';
import { Title } from './screens/title/Title';
import { emptyBrief, Understand, type Brief } from './screens/understand/Understand';
import { FIRST_RUN, newRunCode } from './simulation/scenario';
import { bestAttempt, loadProgress, saveProgress, type Progress } from './storage/progress';

type Screen =
  | { name: 'title' }
  | { name: 'scenarios' }
  | { name: 'map' }
  | { name: 'understand' }
  | { name: 'play'; design: Design; code: string }
  | { name: 'debrief'; run: FinishedRun; score: Score };

/** A surprise run skips the client, so the player starts with every answer. */
const fullBrief: Brief = {
  asked: levelOne.questions.map((question) => question.id),
  estimate: levelOne.estimate.answer,
  risks: [],
};

export function App() {
  const [screen, setScreen] = useState<Screen>({ name: 'title' });
  const [brief, setBrief] = useState(emptyBrief);
  const [progress, setProgress] = useState(loadProgress);

  const toTitle = () => setScreen({ name: 'title' });
  const toScenarios = () => setScreen({ name: 'scenarios' });
  const toMap = () => setScreen({ name: 'map' });
  const change = useCallback((part: Partial<Progress>) => setProgress(saveProgress(part)), []);
  const finishGuide = useCallback(() => change({ guideDone: true }), [change]);
  const finishRun = (run: FinishedRun) => {
    const { simulation, firstDesign, hints } = run;
    const score = scoreRun(simulation, firstDesign, levelOne.budget, hints);
    const attempt = {
      code: simulation.scenario.code,
      score: score.total,
      stars: score.stars,
      cost: simulation.averageCost,
      slowestMs: Math.round(Math.max(...simulation.seconds.map((second) => second.metrics.speedMs))),
    };
    change({ levelOne: [...loadProgress().levelOne, attempt] });
    setScreen({ name: 'debrief', run, score });
  };

  switch (screen.name) {
    case 'title':
      return (
        <Title
          progress={progress}
          onStart={toScenarios}
          onSurprise={() => {
            setBrief(fullBrief);
            setScreen({ name: 'play', design: emptyDesign, code: newRunCode() });
          }}
          onChange={change}
        />
      );
    case 'scenarios':
      return <Scenarios stars={bestAttempt(progress.levelOne)?.stars ?? 0} onChoose={toMap} onLeave={toTitle} />;
    case 'map':
      return (
        <LevelMap
          attempts={progress.levelOne}
          onScenarios={toScenarios}
          onMenu={toTitle}
          onPlay={() => {
            setBrief(emptyBrief);
            setScreen({ name: 'understand' });
          }}
        />
      );
    case 'understand':
      return (
        <Understand
          brief={brief}
          onChange={setBrief}
          onDone={() => setScreen({ name: 'play', design: emptyDesign, code: FIRST_RUN })}
          onLeave={toMap}
        />
      );
    case 'play':
      return (
        <Play
          startDesign={screen.design}
          brief={brief}
          code={screen.code}
          showGuide={!progress.guideDone}
          pauseOnProblem={progress.pauseOnProblem}
          onGuideDone={finishGuide}
          onFinish={finishRun}
          onLeave={toMap}
        />
      );
    case 'debrief': {
      const { run, score } = screen;
      const playAgain = (code: string) => setScreen({ name: 'play', design: run.simulation.target, code });
      return (
        <Debrief
          run={run}
          score={score}
          brief={brief}
          attempts={progress.levelOne}
          onAgain={() => playAgain(run.simulation.scenario.code)}
          onReplay={() => playAgain(newRunCode())}
          onLeave={toMap}
        />
      );
    }
  }
}
