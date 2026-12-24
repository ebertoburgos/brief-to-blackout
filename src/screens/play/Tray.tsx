import { app, componentInfo, databaseTypes, monitoringPrice, storagePrice, type Placeable } from '../../components/catalog';
import { Icon } from '../../components/Icon';
import { has, type Design } from '../../design/design';
import { levelOne } from '../../scenarios/video-streaming/levels/launch';

const prices: Record<Placeable, string> = {
  app: `$${app.price.S.toFixed(2)}`,
  storage: `$${storagePrice.toFixed(2)}`,
  database: `from $${databaseTypes.keyValue.price.S.toFixed(2)}`,
  monitoring: `$${monitoringPrice.toFixed(2)}`,
};

interface Props {
  design: Design;
  armed: Placeable | null;
  onArm: (kind: Placeable | null) => void;
  onPlaceNow: (kind: Placeable) => void;
}

export function Tray({ design, armed, onArm, onPlaceNow }: Props) {
  return (
    <section className="tray" aria-label="Components">
      {levelOne.components.map((kind) => {
        const placed = has(design, kind);
        return (
          <button
            key={kind}
            type="button"
            draggable={!placed}
            disabled={placed}
            aria-pressed={armed === kind}
            title={placed ? 'This level uses one of each' : componentInfo[kind].summary}
            onDragStart={(event) => {
              event.dataTransfer.setData('text/plain', kind);
              event.dataTransfer.effectAllowed = 'copy';
              onArm(null);
            }}
            // A click made with the keyboard has no pointer to place with, so it adds the component directly.
            onClick={(event) => (event.detail === 0 ? onPlaceNow(kind) : onArm(armed === kind ? null : kind))}
          >
            <Icon name={kind} />
            <span className="muted">{placed ? 'Placed' : prices[kind]}</span>
            <strong>{componentInfo[kind].name}</strong>
          </button>
        );
      })}
      {levelOne.components.some((kind) => !has(design, kind)) && (
        <p className="muted">{armed ? 'Now click a spot on the canvas.' : 'Drag onto the canvas, or click one and then click a spot.'}</p>
      )}
    </section>
  );
}
