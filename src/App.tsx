import { useCallback, useState } from 'react';
import { emptyDesign, type Design } from './design/design';
import { levelOne } from './levels/level-1';
import { scoreRun, type Score } from './scoring/score';
import { Debrief } from './screens/debrief/Debrief';
import { LevelMap } from './screens/level-map/LevelMap';
import { Play, type FinishedRun } from './screens/play/Play';
import { emptyBrief, Understand } from './screens/understand/Understand';
import { FIRST_RUN, newRunCode } from './simulation/scenario';
import { loadProgress, saveProgress } from './storage/progress';

type Screen =
  | { name: 'map' }
  | { name: 'understand' }
  | { name: 'play'; design: Design; code: string }
  | { name: 'debrief'; run: FinishedRun; score: Score };

export function App() {
  const [screen, setScreen] = useState<Screen>({ name: 'map' });
  const [brief, setBrief] = useState(emptyBrief);
  const [progress, setProgress] = useState(loadProgress);

  const toMap = () => setScreen({ name: 'map' });
  const finishGuide = useCallback(() => setProgress(saveProgress({ guideDone: true })), []);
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
    setProgress(saveProgress({ levelOne: [...loadProgress().levelOne, attempt] }));
    setScreen({ name: 'debrief', run, score });
  };

  switch (screen.name) {
    case 'map':
      return (
        <LevelMap
          attempts={progress.levelOne}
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
