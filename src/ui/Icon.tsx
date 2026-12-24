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
  menu: <path d="M2 4.5h16M2 10h16M2 15.5h16" />,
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
