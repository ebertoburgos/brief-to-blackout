import {
  Background,
  BaseEdge,
  EdgeLabelRenderer,
  getSmoothStepPath,
  Handle,
  MarkerType,
  Position as Side,
  ReactFlow,
  ReactFlowProvider,
  useNodesInitialized,
  useNodesState,
  useReactFlow,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentType, Kit } from '../../engine/component';
import { nameOf, typeOf, type Design, type Position } from '../../engine/design';
import type { Status } from '../../engine/signal';
import { fits, hasEnd, isUsed } from '../../engine/wiring';
import { Icon, StatusMark } from '../Icon';
import './canvas.css';

export type NodeView = {
  detail: string;
  /** What it cannot work without. It takes the place of the detail. */
  needs?: string;
  watched?: boolean;
  /** Set only during a run. */
  status?: Status;
  secondsLeft?: number | null;
  /** Progress of a change that is coming online, from 0 to 1. */
  change?: { label: string; progress: number; secondsLeft: number };
};
type CardNode = Node<NodeView & { name: string; type: ComponentType; takes: boolean; gives: boolean; running: boolean; onRemove?: () => void }, 'card'>;
/** A line offers its remove button while the player points at it, or has selected it or a card at either end. */
type FlowEdge = Edge<{ flowing: boolean; label: string; offered: boolean; onRemove: () => void }, 'flow'>;

function Card({ data, selected }: NodeProps<CardNode>) {
  const { name, type, takes, gives, detail, needs, watched, status, change, running, secondsLeft, onRemove } = data;
  const classes = ['card', selected && 'selected', running && `run-${status ?? 'unknown'}`].filter(Boolean).join(' ');
  return (
    <div className={classes}>
      {takes && <Handle type="target" position={Side.Left} aria-label="Connect to here" />}
      <div className="card-head">
        <Icon name={type.icon} />
        {watched && status && status !== 'unknown' ? <StatusMark status={status} /> : watched && <Icon name="monitoring" size={18} />}
      </div>
      <strong>{name}</strong>
      <span className={`card-detail ${needs && !change ? 'needs' : ''}`}>{change ? `${change.label}, ${change.secondsLeft} s` : (needs ?? detail)}</span>
      {change && <progress value={change.progress} aria-label={change.label} />}
      {typeof secondsLeft === 'number' && (
        <span className="countdown" aria-label={`Trouble in ${secondsLeft} seconds`}>
          {secondsLeft}
        </span>
      )}
      {onRemove && (
        <button
          type="button"
          className={['remove remove-card nodrag nopan', selected && 'offered'].filter(Boolean).join(' ')}
          aria-label={`Remove ${name}`}
          title="Remove this component"
          onClick={(event) => {
            // The card behind the button would be selected otherwise.
            event.stopPropagation();
            onRemove();
          }}
        >
          ×
        </button>
      )}
      {gives && <Handle type="source" position={Side.Right} aria-label="Connect from here" />}
    </div>
  );
}

function Flow(props: EdgeProps<FlowEdge>) {
  const [path, middleX, middleY] = getSmoothStepPath({ ...props, borderRadius: 10 });
  // Between two cards that nearly touch, the button moves down so that it covers neither the dots nor the button of a card.
  const drop = Math.hypot(props.targetX - props.sourceX, props.targetY - props.sourceY) < 70 ? 28 : 0;
  return (
    <>
      <BaseEdge path={path} markerEnd={props.markerEnd} interactionWidth={24} />
      {props.data?.flowing && <path d={path} className="flow" />}
      <EdgeLabelRenderer>
        <button
          type="button"
          className={['remove remove-line nodrag nopan', props.data?.offered && 'offered'].filter(Boolean).join(' ')}
          style={{ transform: `translate(-50%, -50%) translate(${middleX}px, ${middleY + drop}px)` }}
          aria-label={`Remove the line ${props.data?.label}`}
          title="Remove this line"
          onClick={props.data?.onRemove}
        >
          ×
        </button>
      </EdgeLabelRenderer>
    </>
  );
}

const GRID = 20;
const snap = (value: number) => Math.round(value / GRID) * GRID;
const nodeTypes = { card: Card };
const edgeTypes = { flow: Flow };

interface Props {
  kit: Kit;
  design: Design;
  views: Partial<Record<string, NodeView>>;
  running: boolean;
  paused: boolean;
  selected: string | null;
  armed: string | null;
  /** The kind of component that the current step is about. */
  pointAt?: string;
  onSelect: (kind: string | null) => void;
  onPlace: (kind: string, position: Position) => void;
  onMove: (id: string, position: Position) => void;
  onConnect: (from: string, to: string) => void;
  onDisconnect: (from: string, to: string) => void;
  /** False for a part that has to stay, such as the users, or a store that still holds data during a run. */
  canRemove: (id: string) => boolean;
  onRemove: (id: string) => void;
}

function Diagram(props: Props) {
  const { kit, design, views, running, selected, pointAt, canRemove, onSelect, onDisconnect, onRemove } = props;
  const { screenToFlowPosition, fitView } = useReactFlow();
  // A new level starts at the left, with room to build. An existing design is shown whole.
  const [showWhole] = useState(Object.values(design.parts).some(({ kind }) => !kit.components[kind].fixed));
  const [nodes, setNodes, applyChanges] = useNodesState<CardNode>([]);
  const [selectedLine, setSelectedLine] = useState<string | null>(null);
  /** The part where the player is drawing a line from. */
  const [drawingFrom, setDrawingFrom] = useState<string | null>(null);
  const [pointedLine, setPointedLine] = useState<string | null>(null);

  // The size of the cards is only known once they are drawn.
  const measured = useNodesInitialized();
  const fitted = useRef(false);
  useEffect(() => {
    if (!measured || !showWhole || fitted.current) return;
    fitted.current = true;
    void fitView({ maxZoom: 1, padding: { top: '40px', left: '32px', right: '32px', bottom: '70px' } });
  }, [measured, showWhole, fitView]);

  // The dashboard and the timeline cover the bottom of the canvas during a run, so the whole design moves above them.
  useEffect(() => {
    if (running) void fitView({ maxZoom: 1, duration: 300, padding: { top: '20px', left: '20px', right: '20px', bottom: '250px' } });
  }, [running, fitView]);

  useEffect(() => {
    setNodes((current) =>
      Object.keys(design.parts).map((id) => {
        const type = typeOf(kit, design, id);
        const old = current.find((node) => node.id === id);
        return {
          ...old,
          id,
          type: 'card',
          className: !drawingFrom ? (design.parts[id].kind === pointAt ? 'point-at' : undefined) : drawingFrom === id ? undefined : fits(kit, design, drawingFrom, id) ? 'fits' : 'does-not-fit',
          position: old?.dragging ? old.position : design.parts[id].position,
          selected: selected === id,
          deletable: canRemove(id),
          ariaLabel: nameOf(kit, design, id),
          data: { name: nameOf(kit, design, id), type, takes: hasEnd(kit, design, id, 'to'), gives: hasEnd(kit, design, id, 'from'), running, detail: '', onRemove: canRemove(id) ? () => onRemove(id) : undefined, ...views[id] },
        };
      }),
    );
  }, [kit, design, views, running, selected, canRemove, onRemove, drawingFrom, pointAt, setNodes]);

  const edges = useMemo<FlowEdge[]>(
    () =>
      design.connections.map((link) => {
        const used = isUsed(kit, design, link);
        const flowing = used && running && views[link.to]?.watched === true && !views[link.to]?.change;
        const id = `${link.from}-${link.to}`;
        return {
          id,
          source: link.from,
          target: link.to,
          type: 'flow',
          className: used ? undefined : 'unused',
          selected: selectedLine === id,
          data: {
            flowing,
            label: `from ${nameOf(kit, design, link.from)} to ${nameOf(kit, design, link.to)}`,
            offered: id === selectedLine || id === pointedLine || link.from === selected || link.to === selected,
            onRemove: () => onDisconnect(link.from, link.to),
          },
          markerEnd: { type: MarkerType.ArrowClosed, color: flowing ? '#35d0ba' : '#6d859c' },
        };
      }),
    [kit, design, running, views, selected, selectedLine, pointedLine, onDisconnect],
  );

  const place = (kind: string, x: number, y: number) => {
    const point = screenToFlowPosition({ x, y });
    // Centre the new card under the pointer.
    props.onPlace(kind, { x: snap(point.x - 79), y: snap(point.y - 40) });
  };

  return (
    <ReactFlow
      className={['dark', props.armed && 'armed', props.paused && 'paused'].filter(Boolean).join(' ')}
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      defaultViewport={{ x: 40, y: 60, zoom: 1 }}
      minZoom={0.5}
      maxZoom={1.5}
      snapToGrid
      snapGrid={[GRID, GRID]}
      connectionRadius={60}
      deleteKeyCode={['Backspace', 'Delete']}
      selectionKeyCode={null}
      multiSelectionKeyCode={null}
      onNodesChange={(changes) => {
        applyChanges(changes);
        for (const id of Object.keys(design.parts)) {
          for (const change of changes.getForNode(id)) {
            if (change.type === 'select' && change.selected) onSelect(id);
            // The end of a drag, or a step with the arrow keys.
            if (change.type === 'position' && !change.dragging && change.position) {
              const { x, y } = design.parts[id].position;
              if (change.position.x !== x || change.position.y !== y) props.onMove(id, change.position);
            }
          }
        }
      }}
      onEdgesChange={(changes) => {
        for (const { id } of edges) {
          for (const change of changes.getForElement(id)) {
            if (change.type !== 'select') continue;
            setSelectedLine((current) => (change.selected ? id : current === id ? null : current));
            // Only one thing is selected at a time, so Delete never removes a component along with a line.
            if (change.selected) onSelect(null);
          }
        }
      }}
      onEdgeMouseEnter={(_, edge) => setPointedLine(edge.id)}
      onEdgeMouseLeave={() => setPointedLine(null)}
      // Removing a component takes its lines along in one step, so one undo brings all of it back.
      onDelete={({ nodes: cards, edges: lines }) => {
        if (cards.length > 0) cards.forEach((card) => onRemove(card.id));
        else lines.forEach((line) => onDisconnect(line.source, line.target));
      }}
      onConnect={(link) => props.onConnect(link.source, link.target)}
      onConnectStart={(_, { nodeId }) => setDrawingFrom(nodeId)}
      onConnectEnd={(event, { isValid, toNode }) => {
        setDrawingFrom(null);
        if (isValid || !drawingFrom) return;
        // The line may also end on the card itself, and not only on its dot.
        const { clientX, clientY } = 'changedTouches' in event ? event.changedTouches[0] : event;
        const card = document.elementFromPoint(clientX, clientY)?.closest<HTMLElement>('.react-flow__node');
        const to = toNode?.id ?? card?.dataset.id;
        if (to && to !== drawingFrom) props.onConnect(drawingFrom, to);
      }}
      onPaneClick={(event) => (props.armed ? place(props.armed, event.clientX, event.clientY) : onSelect(null))}
      onDragOver={(event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
      }}
      onDrop={(event) => {
        event.preventDefault();
        const kind = event.dataTransfer.getData('text/plain');
        if (kind in kit.components) place(kind, event.clientX, event.clientY);
      }}
    >
      <Background gap={GRID} color="#2f4154" />
    </ReactFlow>
  );
}

export function Canvas(props: Props) {
  return (
    <ReactFlowProvider>
      <Diagram {...props} />
    </ReactFlowProvider>
  );
}
