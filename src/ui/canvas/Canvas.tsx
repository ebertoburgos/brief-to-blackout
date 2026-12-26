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
  useViewportStore,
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
import { useNarrow, usePortrait, useTouch } from '../device';
import { Icon, StatusMark } from '../Icon';
import { snap, uprightBoard, wideBoard, type Board } from './board';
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
type CardNode = Node<NodeView & { name: string; type: ComponentType; takes: boolean; gives: boolean; running: boolean; upright: boolean; compact: boolean; onRemove?: () => void }, 'card'>;
/** A line offers its remove button while the player points at it, or has selected it or a card at either end. */
type FlowEdge = Edge<{ flowing: boolean; label: string; offered: boolean; compact: boolean; onRemove: () => void }, 'flow'>;

function Card({ data, selected }: NodeProps<CardNode>) {
  const { name, type, takes, gives, detail, needs, watched, status, change, running, upright, compact, secondsLeft, onRemove } = data;
  const classes = ['card', compact && 'compact', selected && 'selected', running && `run-${status ?? 'unknown'}`].filter(Boolean).join(' ');
  return (
    <div className={classes}>
      {takes && <Handle type="target" position={upright ? Side.Top : Side.Left} aria-label="Connect to here" />}
      <div className="card-head">
        <Icon name={type.icon} />
        {compact && needs && !change && <StatusMark status="warning" />}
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
      {gives && <Handle type="source" position={upright ? Side.Bottom : Side.Right} aria-label="Connect from here" />}
    </div>
  );
}

function Flow(props: EdgeProps<FlowEdge>) {
  const zoom = useViewportStore((state) => state.transform[2]);
  const [path, middleX, middleY] = getSmoothStepPath({ ...props, borderRadius: 10 });
  // Between two cards that nearly touch, the button moves down so that it covers neither the dots nor the button of a card.
  const drop = Math.hypot(props.targetX - props.sourceX, props.targetY - props.sourceY) < 70 ? 28 : 0;
  // On a phone the board is often zoomed out, and the button and the line still have to fit a finger.
  const scale = props.data?.compact ? 1 / zoom : 1;
  return (
    <>
      <BaseEdge path={path} markerEnd={props.markerEnd} interactionWidth={24 * scale} />
      {props.data?.flowing && <path d={path} className="flow" />}
      <EdgeLabelRenderer>
        <button
          type="button"
          className={['remove remove-line nodrag nopan', props.data?.offered && 'offered'].filter(Boolean).join(' ')}
          style={{ transform: `translate(-50%, -50%) translate(${middleX}px, ${middleY + drop}px) scale(${scale})` }}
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

/** The space around a design on a phone, and the zoom at which the names on its cards are still easy to read. */
const EDGE = 18;
const READABLE = 0.55;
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
  /** The part that the next tap on a card draws a line from. */
  linkingFrom: string | null;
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

function Diagram({ board, ...props }: Props & { board: Board }) {
  const { kit, design, views, running, selected, linkingFrom, pointAt, canRemove, onSelect, onDisconnect, onRemove } = props;
  const { screenToFlowPosition, fitView, getNodesBounds, setCenter } = useReactFlow();
  const compact = useNarrow();
  const touch = useTouch();
  // A new level starts at the left, with room to build. An existing design is shown whole.
  const [showWhole] = useState(Object.values(design.parts).some(({ kind }) => !kit.components[kind].fixed));
  const [nodes, setNodes, applyChanges] = useNodesState<CardNode>([]);
  const [selectedLine, setSelectedLine] = useState<string | null>(null);
  /** The part where the player is drawing a line from. */
  const [pulledFrom, setPulledFrom] = useState<string | null>(null);
  const drawingFrom = pulledFrom ?? linkingFrom;
  const [pointedLine, setPointedLine] = useState<string | null>(null);

  // The size of the cards is only known once they are drawn.
  const measured = useNodesInitialized();
  const fitted = useRef(false);
  useEffect(() => {
    if (!measured || compact || !showWhole || fitted.current) return;
    fitted.current = true;
    void fitView({ maxZoom: 1, padding: { top: '40px', left: '32px', right: '32px', bottom: '70px' } });
  }, [measured, compact, showWhole, fitView]);

  // The dashboard and the timeline cover the bottom of the canvas during a run, so the whole design moves above them.
  useEffect(() => {
    if (running && !compact) void fitView({ maxZoom: 1, duration: 300, padding: { top: '20px', left: '20px', right: '20px', bottom: '250px' } });
  }, [running, compact, fitView]);

  // On a phone the board shrinks when a panel opens, and there is no room to look for a new card. So the whole design is always shown.
  const width = useViewportStore((state) => state.width);
  const height = useViewportStore((state) => state.height);
  const count = Object.keys(design.parts).length;
  useEffect(() => {
    if (!compact || !measured || width === 0 || height === 0) return;
    const whole = getNodesBounds(Object.keys(design.parts));
    const zoom = Math.min((width - 2 * EDGE) / whole.width, (height - 2 * EDGE) / whole.height);
    // A line can go to any card, so all of them have to be in view then.
    if (selected && !linkingFrom && zoom < READABLE) {
      // With its settings open, the selected card matters more than the whole design.
      const card = getNodesBounds([selected]);
      void setCenter(card.x + card.width / 2, card.y + card.height / 2, { zoom: READABLE });
    } else void fitView({ maxZoom: 1, padding: `${EDGE}px` });
    // Moving a card must not move the board under the finger, so the positions are left out.
  }, [compact, measured, width, height, count, selected, linkingFrom, fitView, getNodesBounds, setCenter]);

  useEffect(() => {
    setNodes((current) =>
      Object.keys(design.parts).map((id) => {
        const type = typeOf(kit, design, id);
        const old = current.find((node) => node.id === id);
        return {
          ...old,
          id,
          type: 'card',
          className: !drawingFrom ? (design.parts[id].kind === pointAt ? 'point-at' : undefined) : drawingFrom === id ? 'starts-here' : fits(kit, design, drawingFrom, id) ? 'fits' : 'does-not-fit',
          position: old?.dragging ? old.position : board.toScreen(design.parts[id].position),
          selected: selected === id,
          deletable: canRemove(id),
          ariaLabel: nameOf(kit, design, id),
          data: { name: nameOf(kit, design, id), type, takes: hasEnd(kit, design, id, 'to'), gives: hasEnd(kit, design, id, 'from'), running, upright: board.upright, compact, detail: '', onRemove: canRemove(id) ? () => onRemove(id) : undefined, ...views[id] },
        };
      }),
    );
  }, [kit, design, views, running, selected, canRemove, onRemove, drawingFrom, pointAt, board, compact, setNodes]);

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
            offered: id === selectedLine || (!compact && (id === pointedLine || link.from === selected || link.to === selected)),
            compact,
            onRemove: () => onDisconnect(link.from, link.to),
          },
          markerEnd: { type: MarkerType.ArrowClosed, color: flowing ? '#35d0ba' : '#6d859c' },
        };
      }),
    [kit, design, running, views, selected, selectedLine, pointedLine, compact, onDisconnect],
  );

  const place = (kind: string, x: number, y: number) => {
    const point = screenToFlowPosition({ x, y });
    // Centre the new card under the pointer.
    const { x: left, y: top } = board.toDesign({ x: point.x - 79, y: point.y - 40 });
    props.onPlace(kind, { x: snap(left), y: snap(top) });
  };

  return (
    <ReactFlow
      className={['dark', compact && 'small', props.armed && 'armed', props.paused && 'paused'].filter(Boolean).join(' ')}
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      defaultViewport={{ x: 40, y: 60, zoom: 1 }}
      minZoom={compact ? 0.2 : 0.4}
      maxZoom={1.5}
      snapToGrid
      snapGrid={board.grid}
      connectionRadius={60}
      // A finger never holds quite still, and a tap must not turn into a drag. A drag must not open the settings either.
      nodeDragThreshold={touch ? 8 : 1}
      selectNodesOnDrag={!touch}
      connectOnClick={!touch}
      deleteKeyCode={['Backspace', 'Delete']}
      selectionKeyCode={null}
      multiSelectionKeyCode={null}
      onNodesChange={(changes) => {
        applyChanges(changes);
        for (const id of Object.keys(design.parts)) {
          for (const change of changes.getForNode(id)) {
            if (change.type === 'select' && change.selected && !linkingFrom) onSelect(id);
            // The end of a drag, or a step with the arrow keys.
            if (change.type === 'position' && !change.dragging && change.position) {
              const { x, y } = design.parts[id].position;
              const to = board.toDesign(change.position);
              if (to.x !== x || to.y !== y) props.onMove(id, to);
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
      // A tap on a card that is selected already has to open its settings again.
      onNodeClick={(_, { id }) => {
        if (linkingFrom) {
          if (id !== linkingFrom) props.onConnect(linkingFrom, id);
        } else if (touch) onSelect(id);
      }}
      onEdgeMouseEnter={(_, edge) => setPointedLine(edge.id)}
      onEdgeMouseLeave={() => setPointedLine(null)}
      // Removing a component takes its lines along in one step, so one undo brings all of it back.
      onDelete={({ nodes: cards, edges: lines }) => {
        if (cards.length > 0) cards.forEach((card) => onRemove(card.id));
        else lines.forEach((line) => onDisconnect(line.source, line.target));
      }}
      onConnect={(link) => props.onConnect(link.source, link.target)}
      onConnectStart={(_, { nodeId }) => setPulledFrom(nodeId)}
      onConnectEnd={(event, { isValid, toNode }) => {
        setPulledFrom(null);
        if (isValid || !pulledFrom) return;
        // The line may also end on the card itself, and not only on its dot.
        const { clientX, clientY } = 'changedTouches' in event ? event.changedTouches[0] : event;
        const card = document.elementFromPoint(clientX, clientY)?.closest<HTMLElement>('.react-flow__node');
        const to = toNode?.id ?? card?.dataset.id;
        if (to && to !== pulledFrom) props.onConnect(pulledFrom, to);
      }}
      onPaneClick={(event) => {
        if (props.armed) place(props.armed, event.clientX, event.clientY);
        else if (!linkingFrom) onSelect(null);
      }}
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
      <Background gap={20} color="#2f4154" />
    </ReactFlow>
  );
}

export function Canvas(props: Props) {
  const narrow = useNarrow();
  const portrait = usePortrait();
  const board = narrow && portrait ? uprightBoard : wideBoard;
  return (
    // Turning the phone draws the board again, because every line then starts at another side of its card.
    <ReactFlowProvider key={board.upright ? 'upright' : 'wide'}>
      <Diagram {...props} board={board} />
    </ReactFlowProvider>
  );
}
