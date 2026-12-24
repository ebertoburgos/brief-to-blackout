import { useState } from 'react';
import type { Run, Second } from '../../engine/run';
import { readSignal, type Signal } from '../../engine/signal';
import { StatusMark } from '../../ui/Icon';
import { useClock } from './RunPanel';

const SHOWN_SECONDS = 60;
const WIDTH = 160;
const HEIGHT = 34;

/** The last minute of one signal. The dashed line is the most it should reach. */
function Trend({ signal, seconds }: { signal: Signal; seconds: Second[] }) {
  const [hovered, setHovered] = useState<number | null>(null);
  const timeOf = useClock();
  const first = Math.max(0, seconds.length - SHOWN_SECONDS);
  const shown = seconds.slice(first);
  const limit = shown.length > 0 ? signal.limit?.(shown.at(-1)!.metrics) : undefined;
  const top = Math.max(...shown.map((second) => signal.value(second.metrics)), limit ?? 0) * 1.1 || 1;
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
        <polyline points={shown.map((second, index) => `${x(index)},${y(signal.value(second.metrics))}`).join(' ')} />
        {point && <line className="cursor" x1={x(hovered!)} x2={x(hovered!)} y1="0" y2={HEIGHT} />}
      </svg>
      {point && (
        <span className="trend-tip">
          {timeOf(first + hovered! + 1)} {readSignal(signal, point.metrics).text}
        </span>
      )}
    </div>
  );
}

interface Props {
  run: Run;
  /** The ids of the signals that monitoring shows. */
  watched: string[];
  slots: number;
  onChooseSignals: () => void;
}

export function Dashboard({ run, watched, slots, onChooseSignals }: Props) {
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
      {watched.map((id) => {
        const signal = run.kit.signals[id];
        const reading = readSignal(signal, run.metrics);
        return (
          <div key={id} className={`tile tile-${reading.status}`}>
            <p>
              <span>{signal.name}</span>
              <StatusMark status={reading.status} />
            </p>
            <strong>{reading.text}</strong>
            <Trend signal={signal} seconds={run.seconds} />
          </div>
        );
      })}
      {watched.length < slots && (
        <button type="button" onClick={onChooseSignals}>
          Watch something else
          <small>
            {slots - watched.length} of {slots} free
          </small>
        </button>
      )}
    </section>
  );
}
