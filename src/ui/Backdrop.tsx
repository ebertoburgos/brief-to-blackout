import { memo, type CSSProperties } from 'react';
import './backdrop.css';

const WIDTH = 1600;
const HEIGHT = 420;

/** Spreads numbers between 0 and 1 without a visible pattern, and always in the same way. */
const spread = (index: number) => (index * 0.618034) % 1;

interface Rack {
  x: number;
  width: number;
  height: number;
}

const row = (count: number, lowest: number, tallest: number, shift: number): Rack[] =>
  Array.from({ length: count }, (_, index) => {
    const step = WIDTH / count;
    return { x: index * step, width: step - 10, height: lowest + spread(index + shift) * (tallest - lowest) };
  });

const far = row(26, 120, 330, 3);
const near = row(17, 60, 210, 8);
const links = [
  [2, 7],
  [6, 12],
  [11, 18],
  [16, 23],
].map(([from, to]) => {
  const [a, b] = [far[from], far[to]];
  const [ax, bx] = [a.x + a.width / 2, b.x + b.width / 2];
  const [ay, by] = [HEIGHT - a.height, HEIGHT - b.height];
  return `M${ax} ${ay}Q${(ax + bx) / 2} ${Math.min(ay, by) - 130} ${bx} ${by}`;
});

/** Rows of small lights, like the ones on servers in a dark room. */
function Lights({ rack, seed }: { rack: Rack; seed: number }) {
  const top = HEIGHT - rack.height;
  return Array.from({ length: Math.floor((rack.height - 16) / 22) }, (_, line) => {
    const chance = spread(seed * 7 + line * 3);
    const className = chance > 0.93 ? 'alert' : chance > 0.62 ? 'busy' : '';
    return (
      <rect
        key={line}
        className={className}
        x={rack.x + 10}
        y={top + 14 + line * 22}
        width={(rack.width - 20) * (0.25 + spread(seed + line * 5) * 0.75)}
        height="4"
        rx="2"
        style={className ? { animationDelay: `${-chance * 9}s` } : undefined}
      />
    );
  });
}

interface Props {
  /** After a run, the lights of the city go out or come back on. Behind the board, they stay dim and still. */
  mood?: 'lit' | 'dark' | 'calm';
}

/** The room behind the screens: a skyline of servers with traffic between them. */
export const Backdrop = memo(function Backdrop({ mood }: Props) {
  return (
    <div className={mood ? `backdrop ${mood}` : 'backdrop'} aria-hidden="true">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="xMidYMax slice">
        {!mood && (
          <g className="links">
            {links.map((path, index) => (
              <g key={path}>
                <path d={path} />
                {[0, 1].map((dot) => (
                  <circle key={dot} r="3.5">
                    <animateMotion dur="7s" begin={`${-index * 1.3 - dot * 3.5}s`} repeatCount="indefinite" path={path} />
                  </circle>
                ))}
              </g>
            ))}
          </g>
        )}
        {[far, near].map((racks, layer) => (
          <g key={layer} className={layer === 0 ? 'far' : 'near'}>
            {racks.map((rack, index) => (
              <g key={index} className="tower" style={{ '--turn': spread(index * 5 + layer) } as CSSProperties}>
                <rect className="rack" x={rack.x} y={HEIGHT - rack.height} width={rack.width} height={rack.height + 10} rx="6" />
                <Lights rack={rack} seed={index + layer * 40} />
              </g>
            ))}
          </g>
        ))}
      </svg>
    </div>
  );
});
