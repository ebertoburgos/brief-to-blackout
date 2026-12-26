import type { ReactNode } from 'react';
import type { Status } from '../engine/signal';

const shapes = {
  viewers: (
    <>
      <circle cx="8" cy="6" r="4" />
      <path d="M1 18c0-5 14-5 14 0M14 3a4 4 0 0 1 0 7M18 18c0-3-1-4-3-5" />
    </>
  ),
  app: (
    <>
      <rect x="1" y="2" width="18" height="7" rx="1.5" />
      <rect x="1" y="11" width="18" height="7" rx="1.5" />
      <path d="M5 5.5h1M5 14.5h1" />
    </>
  ),
  storage: <path d="M1 4h7l2 3h9v11H1z" />,
  database: (
    <>
      <ellipse cx="10" cy="4" rx="8" ry="3" />
      <path d="M2 4v12c0 4 16 4 16 0V4M2 10c0 4 16 4 16 0" />
    </>
  ),
  balancer: (
    <>
      <circle cx="4" cy="10" r="2.5" />
      <path d="M6.5 10H11M11 10V4h4M11 10v6h4M11 10h4" />
      <path d="M15 2.5v3M15 8.5v3M15 14.5v3" strokeWidth="3" />
    </>
  ),
  cache: <path d="M11 1.5L4 11.5h5l-1 7 7-10h-5z" />,
  locations: (
    <>
      <path d="M10 18.5C6 14 4 11 4 8a6 6 0 0 1 12 0c0 3-2 6-6 10.5z" />
      <circle cx="10" cy="8" r="2" />
    </>
  ),
  gateway: (
    <>
      <path d="M10 1.5l7 2.5v5c0 4.5-3 7.5-7 9.5-4-2-7-5-7-9.5V4z" />
      <path d="M7 10l2 2 4-4" />
    </>
  ),
  queue: <path d="M1.5 6h4v8h-4zM8 6h4v8H8zM14.5 6h4v8h-4z" />,
  workers: (
    <>
      <circle cx="10" cy="10" r="3" />
      <path d="M10 1.5v3M10 15.5v3M1.5 10h3M15.5 10h3M4 4l2 2M14 14l2 2M16 4l-2 2M6 14l-2 2" />
    </>
  ),
  failed: (
    <>
      <path d="M2 11v7h16v-7M2 13h4l1.5 2h5l1.5-2h4" />
      <path d="M7.5 2l5 5M12.5 2l-5 5" />
    </>
  ),
  cdn: (
    <>
      <circle cx="10" cy="10" r="8.5" />
      <path d="M1.5 10h17M10 1.5c-5 5-5 12 0 17M10 1.5c5 5 5 12 0 17" />
    </>
  ),
  router: (
    <>
      <circle cx="10" cy="10" r="8.5" />
      <path d="M13.5 6.5l-2 5-5 2 2-5z" />
    </>
  ),
  search: (
    <>
      <circle cx="8.5" cy="8.5" r="6" />
      <path d="M13 13l5.5 5.5" />
    </>
  ),
  replica: (
    <>
      <ellipse cx="7.5" cy="4" rx="6" ry="2.5" />
      <path d="M1.5 4v8c0 3 12 3 12 0V4M16 8c1.7.5 2.5 1.2 2.5 2v6c0 2.5-9 3-11 1" />
    </>
  ),
  feed: <path d="M2 6h12M11 3l3 3-3 3M18 14H6M9 11l-3 3 3 3" />,
  backups: <path d="M3 6V3h14v3M2 6h16v11H2zM10 9v5M7.5 11.5L10 14l2.5-2.5" />,
  release: <path d="M2 10h4M14 10h4M8 7l3 3-3 3M6 5h8v10H6z" />,
  stream: <path d="M2 5h16M2 10h16M2 15h16M6 3v4M11 8v4M15 13v4M14 3v4M5 13v4" />,
  processor: <path d="M3 3h6v6H3zM11 3h6v6h-6zM3 11h6v6H3zM11 11h6v6h-6z" />,
  chart: <path d="M2 17h16M3 13l4-5 4 3 6-8" />,
  clock: <path d="M10 2a8 8 0 1 0 0 16a8 8 0 0 0 0-16M10 5.5V10l3 2" />,
  lake: <path d="M2 6c2.5-2 5-2 8 0s5.5 2 8 0M2 11c2.5-2 5-2 8 0s5.5 2 8 0M2 16c2.5-2 5-2 8 0s5.5 2 8 0" />,
  columns: <path d="M2 3h4v14H2zM8 3h4v14H8zM14 3h4v14h-4z" />,
  schema: <path d="M4 2h9l4 4v12H4zM7 9h7M7 12h7M7 15h4" />,
  quality: <path d="M10 2l7 3v5c0 4-3 7-7 8c-4-1-7-4-7-8V5zM7 10l2 2 4-4" />,
  publish: <path d="M3 13v4h14v-4M10 13V3M6 7l4-4 4 4" />,
  partner: <path d="M2 8h5l2-2h3l6 5-3 3-4-3M7 13l3 3 2-1" />,
  features: <path d="M3 4h14M3 10h14M3 16h14M7 2v4M13 8v4M9 14v4" />,
  training: <path d="M4 16V9M10 16V4M16 16v-5M2 18h16" />,
  registry: <path d="M3 4h14v5H3zM3 11h14v5H3zM6 6.5h2M6 13.5h2" />,
  model: <path d="M10 2v3M10 15v3M2 10h3M15 10h3M6 6h8v8H6z" />,
  vectors: <path d="M3 17L15 5M3 17V8M3 17h9M15 5h-4M15 5v4" />,
  connections: (
    <>
      <rect x="1.5" y="6" width="5" height="8" rx="1" />
      <rect x="13.5" y="6" width="5" height="8" rx="1" />
      <path d="M6.5 8.5h7M6.5 11.5h7" />
    </>
  ),
  coordinator: (
    <>
      <rect x="2" y="2" width="6" height="5" rx="1" />
      <rect x="12" y="7.5" width="6" height="5" rx="1" />
      <rect x="2" y="13" width="6" height="5" rx="1" />
      <path d="M8 4.5h7v3M15 12.5v3H8" />
    </>
  ),
  route: (
    <>
      <circle cx="4" cy="16" r="2" />
      <circle cx="16" cy="4" r="2" />
      <path d="M4 14V9h8V4h2" />
    </>
  ),
  ledger: <path d="M4 2h12v16H4zM7 2v16M9.5 6.5h4M9.5 10h4M9.5 13.5h4" />,
  price: (
    <>
      <path d="M10 2h7.5v7.5L9 18l-7-7z" />
      <circle cx="14" cy="6" r="1" />
    </>
  ),
  topic: (
    <>
      <circle cx="4" cy="10" r="2.5" />
      <path d="M8 6a6 6 0 0 1 0 8M11.5 3.5a9.5 9.5 0 0 1 0 13M15 1.5a13 13 0 0 1 0 17" />
    </>
  ),
  history: (
    <>
      <path d="M2 3h16v14H2zM2 8h16M2 12.5h16M8 3v14M13 3v14" />
    </>
  ),
  monitoring: (
    <>
      <path d="M1 10c4-7 14-7 18 0-4 7-14 7-18 0z" />
      <circle cx="10" cy="10" r="3" />
    </>
  ),
  video: (
    <>
      <rect x="1" y="3" width="18" height="14" rx="2" />
      <path d="M8 7l5 3-5 3z" />
    </>
  ),
  taxi: (
    <>
      <path d="M10 18.5C6 14 4 11 4 8a6 6 0 0 1 12 0c0 3-2 6-6 10.5z" />
      <circle cx="10" cy="8" r="2" />
    </>
  ),
  trading: <path d="M4 3v3M4 13v4M2.5 6h3v7h-3zM10 2v2M10 10v5M8.5 4h3v6h-3zM16 5v3M16 14v4M14.5 8h3v6h-3z" />,
  vehicles: (
    <>
      <path d="M2 14v-4l2.5-1L6 5h8l1.5 4 2.5 1v4zM5 9h10" />
      <circle cx="6" cy="14.5" r="1.8" />
      <circle cx="14" cy="14.5" r="1.8" />
    </>
  ),
  social: (
    <>
      <path d="M2 3h11v8H7l-3 3v-3H2z" />
      <path d="M15.5 7H18v7h-2v3l-3-3H9.5" />
    </>
  ),
  feeds: <path d="M3 2h14v5H3zM3 9.5h14v5H3zM3 18h14M6 4.5h.1M6 12h.1M9 4.5h5M9 12h5" />,
  filter: <path d="M2 3h16l-6 7.5V17l-4-2v-4.5z" />,
  review: (
    <>
      <circle cx="6" cy="6" r="3.5" />
      <path d="M1 17c0-6 10-6 10 0M12 9.5l2.5 2.5L19 7" />
    </>
  ),
  firewall: <path d="M2 3h16v14H2zM2 7.7h16M2 12.3h16M8 3v4.7M13 7.7v4.6M7 12.3V17M12 12.3V17" />,
  signIn: (
    <>
      <circle cx="7" cy="10" r="4" />
      <path d="M11 10h7.5M15 10v3.5M18 10v2.5" />
    </>
  ),
  vault: (
    <>
      <path d="M2 3h16v13H2zM5 16v2M15 16v2" />
      <circle cx="10" cy="9.5" r="3" />
      <path d="M10 5v1.5M10 12.5V14M5.5 9.5H7M13 9.5h1.5" />
    </>
  ),
  accessLog: (
    <>
      <path d="M12 18H3V2h12v6M6 6h6M6 9.5h4" />
      <path d="M8.5 14.5c2.5-4 7.5-4 10 0-2.5 4-7.5 4-10 0zM13.5 14.5h.1" />
    </>
  ),
  card: <path d="M2 4h16v12H2zM2 8h16M5 12.5h4" />,
  payments: (
    <>
      <path d="M2 6h16v11H2zM4 3h12" />
      <circle cx="10" cy="11.5" r="2.5" />
    </>
  ),
  cardVault: <path d="M2 3h16v10H2zM2 6.5h16M7 13v-1.5a3 3 0 0 1 6 0V13M6 13h8v5H6z" />,
  webhook: <path d="M2 4h11v8H7l-3 3v-3H2zM15.5 8l3 3-3 3M9 17h9M18.5 11H15" />,
  approval: <path d="M4 2h12v16H4zM7 6h6M7 13.5l2 2 4-5" />,
  rules: <path d="M9 4h9M9 10h9M9 16h9M2 4l1.5 1.5L6 2.5M2 10l1.5 1.5L6 8.5M2.5 14l3.5 4M6 14l-3.5 4" />,
  screening: (
    <>
      <path d="M2 2h10v6M2 2v14h6M5 6h4M5 9.5h2" />
      <circle cx="13" cy="13" r="3.5" />
      <path d="M15.5 15.5l3 3" />
    </>
  ),
  target: <path d="M10 2a8 8 0 1 0 0 16a8 8 0 0 0 0-16M10 6.5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 0 0 0-7" />,
  add: <path d="M10 3v14M3 10h14" />,
  alert: <path d="M10 2l8.5 15.5h-17zM10 8v4M10 14.8v.1" />,
  menu: <path d="M2 4.5h16M2 10h16M2 15.5h16" />,
  next: <path d="M3 10h13M11 5l5 5-5 5" />,
  debrief: <path d="M4 2h12v16H4zM7 6h6M7 10h6M7 14h3" />,
  retry: <path d="M4 3v4h4M4.5 7a7 7 0 1 1-1.3 5" />,
  shuffle: <path d="M2 5h3l8 10h5M2 15h3l2.5-3M10.5 8l2.5-3h5M15.5 2.5L18 5l-2.5 2.5M15.5 12.5L18 15l-2.5 2.5" />,
  levels: (
    <>
      <circle cx="4" cy="15.5" r="2" />
      <circle cx="16" cy="4.5" r="2" />
      <path d="M6 15.5h6a3 3 0 0 0 0-5.5H8a3 3 0 0 1 0-5.5h6" />
    </>
  ),
  scenarios: <path d="M3 3h5.5v5.5H3zM11.5 3H17v5.5h-5.5zM3 11.5h5.5V17H3zM11.5 11.5H17V17h-5.5z" />,
  home: <path d="M2 10l8-7 8 7M4.5 8v9h11V8M8 17v-5h4v5" />,
  undo: <path d="M7 4L3 8l4 4M3 8h9a4 4 0 0 1 0 8H8" />,
  redo: <path d="M13 4l4 4-4 4M17 8H8a4 4 0 0 0 0 8h4" />,
  pause: <path d="M7 4v12M13 4v12" strokeWidth="3" />,
  play: <path d="M6 4l10 6-10 6z" fill="currentColor" />,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof shapes;

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {shapes[name]}
    </svg>
  );
}

const statusNames: Record<Status, string> = { good: 'Good', warning: 'Warning', bad: 'Broken', unknown: 'Not watched' };

/** Every status has its own shape, so it never depends on colour alone. */
export function StatusMark({ status }: { status: Status }) {
  return (
    <svg className={`status status-${status}`} width="20" height="20" viewBox="0 0 20 20" role="img" aria-label={statusNames[status]}>
      {status === 'good' && (
        <>
          <circle cx="10" cy="10" r="9" />
          <path d="M6 10l3 3 5-6" />
        </>
      )}
      {status === 'warning' && (
        <>
          <path className="body" d="M10 1.5l9 16.5H1z" />
          <path d="M10 8v4M10 15v.1" />
        </>
      )}
      {status === 'bad' && (
        <>
          <rect x="1" y="1" width="18" height="18" rx="3" />
          <path d="M6 6l8 8M14 6l-8 8" />
        </>
      )}
      {status === 'unknown' && (
        <>
          <circle cx="10" cy="10" r="8.5" />
          <path d="M7.6 8a2.4 2.4 0 1 1 3.4 2.2c-.7.3-1 .8-1 1.5M10 14.5v.1" />
        </>
      )}
    </svg>
  );
}
