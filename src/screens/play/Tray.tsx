import type { Kit } from '../../engine/component';
import { canPlace, partsOf, type Design } from '../../engine/design';
import { Icon } from '../../ui/Icon';

interface Props {
  /** On a touch screen, one tap adds a component at its usual spot. */
  touch: boolean;
  kit: Kit;
  design: Design;
  /** The kind that the next click on the canvas places. */
  armed: string | null;
  /** The kind that the current step is about. */
  pointAt?: string;
  /** Explains how to place a component, until the player has done it once. */
  explain: boolean;
  onArm: (kind: string | null) => void;
  onPlaceNow: (kind: string) => void;
}

/** With more components than this, the cards get narrower and the explanation gets its own line. */
const MANY = 5;

export function Tray({ touch, kit, design, armed, pointAt, explain, onArm, onPlaceNow }: Props) {
  const types = Object.entries(kit.components).filter(([, type]) => !type.fixed);
  return (
    <section className={types.length > MANY ? 'tray many' : 'tray'} aria-label="Components">
      {types.map(([kind, type]) => {
        const placed = !canPlace(kit, design, kind);
        const { limit = 1 } = type;
        const used = partsOf(design, kind).length;
        return (
          <button
            key={kind}
            type="button"
            draggable={!placed && !touch}
            disabled={placed}
            className={kind === pointAt && used === 0 ? 'point-at' : undefined}
            aria-pressed={armed === kind}
            title={placed ? `This level uses ${limit === 1 ? 'one of each' : `up to ${limit}`}` : type.summary}
            onDragStart={(event) => {
              event.dataTransfer.setData('text/plain', kind);
              event.dataTransfer.effectAllowed = 'copy';
              onArm(null);
            }}
            // A click made with the keyboard has no pointer to place with, so it adds the component directly.
            onClick={(event) => (touch || event.detail === 0 ? onPlaceNow(kind) : onArm(armed === kind ? null : kind))}
          >
            <Icon name={type.icon} />
            <span className="muted">{placed ? 'Placed' : limit > 1 && used > 0 ? `${used} of ${limit}` : type.priceNote}</span>
            <strong>{type.name}</strong>
          </button>
        );
      })}
      {types.every(([kind]) => !canPlace(kit, design, kind)) && <p className="muted all-placed">Every component is on the board. Tap one to change or connect it.</p>}
      {(armed || explain) && (
        <p className="muted">{touch ? 'Tap a component to add it to the board.' : armed ? 'Now click a spot on the canvas.' : 'Drag onto the canvas, or click one and then click a spot.'}</p>
      )}
    </section>
  );
}
