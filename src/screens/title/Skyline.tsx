import { Icon } from '../../components/Icon';

const parts = [
  { icon: 'viewers', x: 90, y: 260 },
  { icon: 'app', x: 290, y: 150 },
  { icon: 'app', x: 290, y: 370 },
  { icon: 'storage', x: 490, y: 90 },
  { icon: 'database', x: 490, y: 260 },
  { icon: 'monitoring', x: 490, y: 430 },
] as const;

const routes: [from: number, to: number, failing?: boolean][] = [
  [0, 1],
  [0, 2, true],
  [1, 3],
  [1, 4],
  [2, 4, true],
  [2, 5],
];

/** The picture on the title screen: a small system with live traffic, and one server in trouble. */
export function Skyline() {
  return (
    <svg className="skyline" viewBox="0 0 580 520" aria-hidden="true">
      {routes.map(([from, to, failing], index) => {
        const a = parts[from];
        const b = parts[to];
        const middle = (a.x + b.x) / 2;
        const path = `M${a.x} ${a.y}C${middle} ${a.y} ${middle} ${b.y} ${b.x} ${b.y}`;
        return (
          <g key={path} className={failing ? 'failing' : ''}>
            <path d={path} />
            {[0, 1, 2].map((dot) => (
              <circle key={dot} r="4">
                <animateMotion dur="3s" begin={`${index * 0.35 - dot - 3}s`} repeatCount="indefinite" path={path} />
              </circle>
            ))}
          </g>
        );
      })}
      {parts.map(({ icon, x, y }, index) => (
        <g key={index} className={index === 2 ? 'part failing' : 'part'} transform={`translate(${x - 38} ${y - 38})`}>
          <rect width="76" height="76" rx="16" />
          <g transform="translate(20 20)">
            <Icon name={icon} size={36} />
          </g>
        </g>
      ))}
    </svg>
  );
}
