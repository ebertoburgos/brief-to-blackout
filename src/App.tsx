import { useCallback, useState } from 'react';
import { emptyDesign, type Design } from './design/design';
import { levelOne } from './levels/level-1';
import { scoreRun, type Score } from './scoring/score';
import { Debrief } from './screens/debrief/Debrief';
import { Finale } from './screens/finale/Finale';
import type { Place } from './screens/GameMenu';
import { LevelMap } from './screens/level-map/LevelMap';
import { Play, type FinishedRun } from './screens/play/Play';
import { Scenarios } from './screens/scenarios/Scenarios';
import { Title } from './screens/title/Title';
import { emptyBrief, Understand, type Brief } from './screens/understand/Understand';
import { FIRST_RUN, newRunCode } from './simulation/scenario';
import { bestAttempt, loadProgress, saveProgress, type Attempt, type Progress } from './storage/progress';

type Screen =
  | { name: Place }
  | { name: 'understand' }
  | { name: 'play'; design: Design; code: string }
  | { name: 'finale'; run: FinishedRun; score: Score; earlier: Attempt[] }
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

  const go = (place: Place) => setScreen({ name: place });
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
    const earlier = loadProgress().levelOne;
    change({ levelOne: [...earlier, attempt] });
    setScreen({ name: 'finale', run, score, earlier });
  };
  const playAgain = (run: FinishedRun, code: string) => setScreen({ name: 'play', design: run.simulation.target, code });

  switch (screen.name) {
    case 'title':
      return (
        <Title
          progress={progress}
          onStart={() => go('scenarios')}
          onSurprise={() => {
            setBrief(fullBrief);
            setScreen({ name: 'play', design: emptyDesign, code: newRunCode() });
          }}
          onChange={change}
        />
      );
    case 'scenarios':
      return <Scenarios stars={bestAttempt(progress.levelOne)?.stars ?? 0} onChoose={() => go('map')} onLeave={() => go('title')} />;
    case 'map':
      return (
        <LevelMap
          attempts={progress.levelOne}
          onScenarios={() => go('scenarios')}
          onMenu={() => go('title')}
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
          onGo={go}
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
          onGo={go}
        />
      );
    case 'finale': {
      const { run, score, earlier } = screen;
      return (
        <Finale
          run={run}
          score={score}
          earlier={earlier}
          onDebrief={() => setScreen({ name: 'debrief', run, score })}
          onRetry={() => playAgain(run, run.simulation.scenario.code)}
          onLevels={() => go('map')}
        />
      );
    }
    case 'debrief': {
      const { run, score } = screen;
      return (
        <Debrief
          run={run}
          score={score}
          brief={brief}
          attempts={progress.levelOne}
          onAgain={() => playAgain(run, run.simulation.scenario.code)}
          onReplay={() => playAgain(run, newRunCode())}
          onGo={go}
        />
      );
    }
  }
}
