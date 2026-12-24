import { connected, has, type Design } from '../../design/design';

/** Teaches the controls, not the answer. Each message goes away as soon as you do what it says. */
export function guideMessage(design: Design, opened: boolean): string | null {
  if (!has(design, 'app')) return 'Drag the app server next to your viewers';
  if (!connected(design, 'viewers', 'app')) return 'Pull a line from viewers to the server';
  if (!opened) return 'Click the app server to see its settings';
  return null;
}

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
