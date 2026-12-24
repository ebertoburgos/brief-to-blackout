interface Props {
  failed?: boolean;
  onRetry: () => void;
  onLeave: () => void;
}

/** Shown while a level is downloaded, which is usually too short to notice. */
export function LoadingLevel({ failed, onRetry, onLeave }: Props) {
  if (!failed) return <main className="loading-level" aria-busy="true" />;
  return (
    <main className="loading-level">
      <h1>This level did not load</h1>
      <p>Check your internet connection. If the game was updated while you had it open, reload the page.</p>
      <p>
        <button type="button" className="primary" onClick={onRetry}>
          Try again
        </button>{' '}
        <button type="button" onClick={onLeave}>
          Back to the levels
        </button>
      </p>
    </main>
  );
}
