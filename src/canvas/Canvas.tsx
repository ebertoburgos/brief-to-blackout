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
  useNodesState,
  useReactFlow,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useEffect, useMemo, useState } from 'react';
import { componentInfo, type ComponentKind, type Placeable } from '../components/catalog';
import { Icon, StatusMark, type Status } from '../components/Icon';
import type { Design, Position } from '../design/design';
import './canvas.css';

export type NodeView = {
  detail: string;
  watched?: boolean;
  /** Set only during a run. */
  status?: Status;
  secondsLeft?: number | null;
  /** Progress of a change that is coming online, from 0 to 1. */
  change?: { label: string; progress: number; secondsLeft: number };
};
type CardNode = Node<NodeView & { kind: ComponentKind; running: boolean }, 'card'>;
type FlowEdge = Edge<{ flowing: boolean; onRemove: () => void }, 'flow'>;

function Card({ data, selected }: NodeProps<CardNode>) {
  const { kind, detail, watched, status, change, running, secondsLeft } = data;
  const connects = kind !== 'monitoring';
  const classes = ['card', selected && 'selected', running && `run-${status ?? 'unknown'}`].filter(Boolean).join(' ');
  return (
    <div className={classes}>
      {connects && kind !== 'viewers' && <Handle type="target" position={Side.Left} aria-label="Connect to here" />}
      <div className="card-head">
        <Icon name={kind} />
        {watched && status && status !== 'unknown' ? <StatusMark status={status} /> : watched && <Icon name="monitoring" size={18} />}
      </div>
      <strong>{componentInfo[kind].name}</strong>
      <span className="card-detail">{change ? `${change.label}, ${change.secondsLeft} s` : detail}</span>
      {change && <progress value={change.progress} aria-label={change.label} />}
      {typeof secondsLeft === 'number' && (
        <span className="countdown" aria-label={`Trouble in ${secondsLeft} seconds`}>
          {secondsLeft}
        </span>
      )}
      {(kind === 'viewers' || kind === 'app') && <Handle type="source" position={Side.Right} aria-label="Connect from here" />}
    </div>
  );
}

function Flow(props: EdgeProps<FlowEdge>) {
  const [path, middleX, middleY] = getSmoothStepPath({ ...props, borderRadius: 10 });
  return (
    <>
      <BaseEdge path={path} markerEnd={props.markerEnd} interactionWidth={24} />
      {props.data?.flowing && <path d={path} className="flow" />}
      {props.selected && (
        <EdgeLabelRenderer>
          <button
            type="button"
            className="remove-line nodrag nopan"
            style={{ transform: `translate(-50%, -160%) translate(${middleX}px, ${middleY}px)` }}
            onClick={props.data?.onRemove}
          >
            Remove line
          </button>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

const GRID = 20;
const snap = (value: number) => Math.round(value / GRID) * GRID;
const nodeTypes = { card: Card };
const edgeTypes = { flow: Flow };

interface Props {
  design: Design;
  views: Partial<Record<ComponentKind, NodeView>>;
  running: boolean;
  paused: boolean;
  selected: ComponentKind | null;
  armed: Placeable | null;
  onSelect: (kind: ComponentKind | null) => void;
  onPlace: (kind: Placeable, position: Position) => void;
  onMove: (kind: ComponentKind, position: Position) => void;
  onConnect: (from: ComponentKind, to: ComponentKind) => void;
  onDisconnect: (from: ComponentKind, to: ComponentKind) => void;
  onRemove: (kind: ComponentKind) => void;
}

function Diagram(props: Props) {
  const { design, views, running, selected, onSelect, onDisconnect } = props;
  const { screenToFlowPosition } = useReactFlow();
  // A new level starts at the left, with room to build. An existing design is shown whole.
  const [showWhole] = useState(Object.keys(design.positions).length > 1);
  const [nodes, setNodes, applyChanges] = useNodesState<CardNode>([]);
  const [selectedLine, setSelectedLine] = useState<string | null>(null);

  useEffect(() => {
    setNodes((current) =>
      (Object.keys(design.positions) as ComponentKind[]).map((kind) => {
        const old = current.find((node) => node.id === kind);
        return {
          ...old,
          id: kind,
          type: 'card',
          position: old?.dragging ? old.position : design.positions[kind]!,
          selected: selected === kind,
          deletable: kind !== 'viewers',
          ariaLabel: componentInfo[kind].name,
          data: { kind, running, detail: '', ...views[kind] },
        };
      }),
    );
  }, [design.positions, views, running, selected, setNodes]);

  const edges = useMemo<FlowEdge[]>(
    () =>
      design.connections.map((link) => {
        const flowing = running && views[link.to]?.watched === true && !views[link.to]?.change;
        const id = `${link.from}-${link.to}`;
        return {
          id,
          source: link.from,
          target: link.to,
          type: 'flow',
          selected: selectedLine === id,
          data: { flowing, onRemove: () => onDisconnect(link.from, link.to) },
          markerEnd: { type: MarkerType.ArrowClosed, color: flowing ? '#35d0ba' : '#6d859c' },
        };
      }),
    [design.connections, running, views, selectedLine, onDisconnect],
  );

  const place = (kind: string, x: number, y: number) => {
    const point = screenToFlowPosition({ x, y });
    // Centre the new card under the pointer.
    props.onPlace(kind as Placeable, { x: snap(point.x - 79), y: snap(point.y - 40) });
  };

  return (
    <ReactFlow
      className={['dark', props.armed && 'armed', props.paused && 'paused'].filter(Boolean).join(' ')}
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      defaultViewport={{ x: 40, y: 60, zoom: 1 }}
      fitView={showWhole}
      fitViewOptions={{ maxZoom: 1, padding: 0.12 }}
      minZoom={0.5}
      maxZoom={1.5}
      snapToGrid
      snapGrid={[GRID, GRID]}
      connectionRadius={60}
      deleteKeyCode={['Backspace', 'Delete']}
      onNodesChange={(changes) => {
        applyChanges(changes);
        for (const kind of Object.keys(design.positions) as ComponentKind[]) {
          if (changes.getForNode(kind).some((change) => change.type === 'select' && change.selected)) onSelect(kind);
        }
      }}
      onEdgesChange={(changes) => {
        for (const { id } of edges) {
          for (const change of changes.getForElement(id)) {
            if (change.type === 'select') setSelectedLine((current) => (change.selected ? id : current === id ? null : current));
          }
        }
      }}
      onNodeDragStop={(_, node) => props.onMove(node.id as ComponentKind, node.position)}
      onNodesDelete={(deleted) => deleted.forEach((node) => props.onRemove(node.id as ComponentKind))}
      onEdgesDelete={(deleted) =>
        deleted.forEach((edge) => props.onDisconnect(edge.source as ComponentKind, edge.target as ComponentKind))
      }
      onConnect={(link) => props.onConnect(link.source as ComponentKind, link.target as ComponentKind)}
      onPaneClick={(event) => (props.armed ? place(props.armed, event.clientX, event.clientY) : onSelect(null))}
      onDragOver={(event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
      }}
      onDrop={(event) => {
        event.preventDefault();
        const kind = event.dataTransfer.getData('text/plain');
        if (kind in componentInfo && kind !== 'viewers') place(kind, event.clientX, event.clientY);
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
