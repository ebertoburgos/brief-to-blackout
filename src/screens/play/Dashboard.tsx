import { useState } from 'react';
import { signals, signalSlots, type Signal } from '../../components/catalog';
import { StatusMark } from '../../components/Icon';
import type { Second, Simulation } from '../../simulation/simulation';
import { limitOf, readSignal, valueOf } from './readings';
import { clock } from './RunPanel';

const SHOWN_SECONDS = 60;
const WIDTH = 160;
const HEIGHT = 34;

/** The last minute of one signal. The dashed line is the most it should reach. */
function Trend({ signal, seconds }: { signal: Signal; seconds: Second[] }) {
  const [hovered, setHovered] = useState<number | null>(null);
  const first = Math.max(0, seconds.length - SHOWN_SECONDS);
  const shown = seconds.slice(first);
  const limit = limitOf(signal, shown.at(-1)?.metrics);
  const top = Math.max(...shown.map((second) => valueOf(signal, second.metrics)), limit ?? 0) * 1.1 || 1;
  const x = (index: number) => (index / (SHOWN_SECONDS - 1)) * WIDTH;
  const y = (value: number) => HEIGHT - 2 - (value / top) * (HEIGHT - 4);
  const point = hovered === null ? undefined : shown[hovered];

  return (
    <div
      className="trend"
      onPointerMove={(event) => {
        const box = event.currentTarget.getBoundingClientRect();
        const index = Math.round(((event.clientX - box.left) / box.width) * (SHOWN_SECONDS - 1));
        setHovered(index >= 0 && index < shown.length ? index : null);
      }}
      onPointerLeave={() => setHovered(null)}
    >
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
        {limit !== undefined && <line className="limit" x1="0" x2={WIDTH} y1={y(limit)} y2={y(limit)} />}
        <polyline points={shown.map((second, index) => `${x(index)},${y(valueOf(signal, second.metrics))}`).join(' ')} />
        {point && <line className="cursor" x1={x(hovered!)} x2={x(hovered!)} y1="0" y2={HEIGHT} />}
      </svg>
      {point && (
        <span className="trend-tip">
          {clock(first + hovered! + 1)} {readSignal(signal, point.metrics).text}
        </span>
      )}
    </div>
  );
}

interface Props {
  simulation: Simulation;
  watched: Signal[];
  onChooseSignals: () => void;
}

export function Dashboard({ simulation, watched, onChooseSignals }: Props) {
  if (watched.length === 0) {
    return (
      <section className="dashboard empty" aria-label="Monitoring dashboard">
        <strong>No dashboard</strong>
        <span>You cannot see what happens inside. Add monitoring from the tray below, and choose what it watches.</span>
      </section>
    );
  }
  return (
    <section className="dashboard" aria-label="Monitoring dashboard">
      {watched.map((signal) => {
        const reading = readSignal(signal, simulation.metrics);
        return (
          <div key={signal} className={`tile tile-${reading.status}`}>
            <p>
              <span>{signals[signal].name}</span>
              <StatusMark status={reading.status} />
            </p>
            <strong>{reading.text}</strong>
            <Trend signal={signal} seconds={simulation.seconds} />
          </div>
        );
      })}
      {watched.length < signalSlots && (
        <button type="button" onClick={onChooseSignals}>
          Watch something else
          <small>
            {signalSlots - watched.length} of {signalSlots} free
          </small>
        </button>
      )}
    </section>
  );
}
