/** Teaches the controls, not the answer. Each message goes away as soon as you do what it says. */
export function Guide({ message, onSkip }: { message: string; onSkip: () => void }) {
  return (
    <div className="guide" role="status">
      <strong>{message}</strong>
      <button type="button" className="link" onClick={onSkip}>
        Skip guide
      </button>
    </div>
  );
}
