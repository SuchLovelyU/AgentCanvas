import {
  ReactFlow,
  Background,
  Handle,
  Position,
  MarkerType,
  type NodeProps,
  type Node,
} from '@xyflow/react';
import { Terminal } from 'lucide-react';
import { Avatar } from './ui';
import type { Pipeline, Role } from '../shared/model';
type CardNode = Node<Role & { index: number }, 'card'>;
function Card({ data, selected }: NodeProps<CardNode>) {
  return (
    <div className={'card glass ' + (selected ? 'chosen' : '')}>
      <Handle type="target" position={Position.Left} />
      <div className="row">
        <Avatar icon={data.icon} />
        <b className="clip">{data.role || '未命名'}</b>
        <i />
        <small>{String(data.index + 1).padStart(2, '0')}</small>
      </div>
      <p className="clip">{data.summary}</p>
      <div className="row foot">
        <Terminal size={14} />
        模拟 Worker
        <i />
        待执行
      </div>
      <Handle type="source" position={Position.Right} />
    </div>
  );
}
const nodeTypes = { card: Card };
export function Canvas({ flow }: { flow: Pipeline }) {
  const nodes: CardNode[] = flow.nodes.map((n, index) => ({
    id: n.id,
    type: 'card',
    position: flow.positions[n.id]!,
    data: { ...n, index },
  }));
  return (
    <div className="canvas">
      <ReactFlow
        nodes={nodes}
        nodeTypes={nodeTypes}
        edges={flow.edges.map(({ from, to }) => ({
          id: from + '-' + to,
          source: from,
          target: to,
          markerEnd: { type: MarkerType.Arrow, color: '#afb6c2' },
          style: { stroke: '#afb6c2', strokeWidth: 2 },
        }))}
        nodesConnectable={false}
        nodesDraggable={false}
        fitView
        fitViewOptions={{ padding: 0.05, maxZoom: 1.1 }}
      >
        <Background gap={20} size={1.15} color="#dedfda" />
      </ReactFlow>
    </div>
  );
}
