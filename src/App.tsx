import { useCallback, useEffect, useRef, useState } from 'react';
import { emptyDesign, type Design } from './design/design';
import { levelOne } from './scenarios/video-streaming/levels/launch';
import { addressOf, pageTitle, routeFrom, type Route } from './routes';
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
import video from './scenarios/video-streaming';
import { addAttempt, attemptsOn, bestAttempt, changeSettings, clearAttempts, loadProgress, type Attempt, type Settings } from './storage/progress';

type Screen =
  | { name: 'title' }
  | { name: 'scenarios' }
  | { name: 'map'; level: string }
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

function screenFor(route: Route): Screen {
  switch (route.page) {
    case 'title':
    case 'scenarios':
      return { name: route.page };
    case 'map':
      return { name: 'map', level: route.level };
    case 'level':
      return route.code === FIRST_RUN ? { name: 'understand' } : { name: 'play', design: emptyDesign, code: route.code };
  }
}

function routeOf(screen: Screen): Route {
  switch (screen.name) {
    case 'title':
    case 'scenarios':
      return { page: screen.name };
    case 'map':
      return { page: 'map', level: screen.level };
    case 'understand':
      return { page: 'level', code: FIRST_RUN };
    case 'play':
      return { page: 'level', code: screen.code };
    case 'finale':
    case 'debrief':
      return { page: 'level', code: screen.run.simulation.scenario.code };
  }
}

const briefFor = (screen: Screen) => (screen.name === 'play' ? fullBrief : emptyBrief);

/** Keeps the address bar and the screen the same, so links can be shared and Back works. */
function useAddress(screen: Screen, onOpen: (screen: Screen) => void): number {
  const [leaveRequests, setLeaveRequests] = useState(0);
  const route = routeOf(screen);
  const address = addressOf(route);
  const title = pageTitle(route);
  const lastScreen = useRef<Screen['name'] | null>(null);

  useEffect(() => {
    // Looking at another level on the map is not a step that Back should return to.
    const isStep = lastScreen.current !== null && !(lastScreen.current === 'map' && screen.name === 'map');
    lastScreen.current = screen.name;
    document.title = title;
    if (location.hash !== address) history[isStep ? 'pushState' : 'replaceState'](null, '', address);
  }, [screen.name, address, title]);

  useEffect(() => {
    const onMove = () => {
      if (location.hash === address) return;
      if (screen.name === 'play') {
        history.pushState(null, '', address);
        setLeaveRequests((count) => count + 1);
      } else onOpen(screenFor(routeFrom(location.hash)));
    };
    addEventListener('popstate', onMove);
    return () => removeEventListener('popstate', onMove);
  }, [screen.name, address, onOpen]);

  return leaveRequests;
}

export function App() {
  const [screen, setScreen] = useState<Screen>(() => screenFor(routeFrom(location.hash)));
  const [brief, setBrief] = useState(() => briefFor(screen));
  const [progress, setProgress] = useState(loadProgress);

  const open = useCallback((next: Screen) => {
    setBrief(briefFor(next));
    setScreen(next);
  }, []);
  const leaveRequests = useAddress(screen, open);
  const go = (place: Place) => open(place === 'map' ? { name: 'map', level: video.levels[0].id } : screenFor({ page: place }));
  const attempts = attemptsOn(progress, video.id, 'launch');
  const change = useCallback((part: Partial<Settings>) => setProgress(changeSettings(part)), []);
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
    setProgress(addAttempt(video.id, 'launch', attempt));
    setScreen({ name: 'finale', run, score, earlier: attempts });
  };
  const playAgain = (run: FinishedRun, code: string) => setScreen({ name: 'play', design: run.simulation.target, code });

  switch (screen.name) {
    case 'title':
      return (
        <Title
          progress={progress}
          onStart={() => go('scenarios')}
          onSurprise={() => open({ name: 'play', design: emptyDesign, code: newRunCode() })}
          onChange={change}
          onClear={() => setProgress(clearAttempts())}
        />
      );
    case 'scenarios':
      return <Scenarios stars={bestAttempt(attempts)?.stars ?? 0} onChoose={() => go('map')} onLeave={() => go('title')} />;
    case 'map':
      return (
        <LevelMap
          attempts={attempts}
          shown={screen.level}
          onShow={(level) => setScreen({ name: 'map', level })}
          onScenarios={() => go('scenarios')}
          onMenu={() => go('title')}
          onPlay={() => open({ name: 'understand' })}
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
          showGuide={!progress.settings.guideDone}
          pauseOnProblem={progress.settings.pauseOnProblem}
          onGuideDone={finishGuide}
          onFinish={finishRun}
          leaveRequests={leaveRequests}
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
          onGo={go}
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
          attempts={attempts}
          onAgain={() => playAgain(run, run.simulation.scenario.code)}
          onReplay={() => playAgain(run, newRunCode())}
          onGo={go}
        />
      );
    }
  }
}
