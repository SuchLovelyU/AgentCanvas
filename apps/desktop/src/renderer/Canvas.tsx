import type { NodeRun } from '@agentcanvas/engine';
import type { RecordView } from '../shared/records';
import { status, duration, outcome } from './events';
import { useState, useRef, useEffect } from 'react';
import {
  ReactFlow,
  Handle,
  Position,
  MarkerType,
  ReactFlowProvider,
  useReactFlow,
  useViewport,
  type NodeProps,
  type Node,
  SelectionMode,
} from '@xyflow/react';
import {
  Terminal,
  Maximize,
  Plus,
  Minus,
  Copy,
  Trash,
  SquareDashed,
  MousePointer2,
} from 'lucide-react';
import { Avatar } from './ui';
import type { Pipeline, Role } from '../shared/model';
import { duplicate, insert, remove, validate, label, type Edit, type Point } from '../shared/graph';
type CardNode = Node<Role & { index: number; result?: NodeRun }, 'card'>;
function Card({ data, selected }: NodeProps<CardNode>) {
  const result = data.result;
  const attempt = result?.attempts.at(-1);
  return (
    <div className={'card glass ' + (result?.status ?? '') + ' ' + (selected ? 'chosen' : '')}>
      <Handle type="target" position={Position.Left} />
      <div className="row">
        <Avatar icon={data.icon} />
        <b className="clip">{data.role || '未命名'}</b>
        <i />
        <small>{String(data.index + 1).padStart(2, '0')}</small>
      </div>
      <p className="clip">
        {attempt?.result?.type === 'failed'
          ? '模拟执行失败'
          : (outcome(attempt)?.split('\n')[1] ?? outcome(attempt) ?? data.summary)}
      </p>
      <div className="row foot">
        <Terminal size={14} />
        模拟 Worker
        <i />
        <span>{result ? status[result.status] : '待执行'}</span>
      </div>
      <Handle type="source" position={Position.Right} />
    </div>
  );
}
const nodeTypes = { card: Card };

type Props = {
  flow: Pipeline;
  record?: RecordView;
  edit: Edit;
  open?: (id: string) => void;
  onDelete?: (ids: string[]) => void;
};
const fit = { padding: 0.055, maxZoom: 1.1 };
export function Canvas(props: Props) {
  return (
    <ReactFlowProvider>
      <Board {...props} />
    </ReactFlowProvider>
  );
}
function Board({ flow, edit, open, onDelete, record }: Props) {
  const area = useRef<HTMLDivElement>(null);
  const rf = useReactFlow();
  const { zoom } = useViewport();
  const [popup, show] = useState<Point & { id?: string; menu?: boolean; edge?: number }>();
  const [error, warn] = useState('');
  const [box, toggle] = useState(false);
  // Keep intermediate drag frames local. Persist only the final positions.
  const [moving, move] = useState<Record<string, Point>>({});
  const selected = flow.selection ?? [];
  const nodes: CardNode[] = flow.nodes.map((n, index) => ({
    id: n.id,
    type: 'card',
    position: moving[n.id] ?? flow.positions[n.id]!,
    selected: selected.includes(n.id),
    data: { ...n, index, result: record?.run.nodes[index] },
  }));
  const current = flow.nodes.find((n) => n.id === popup?.id);
  const edge = popup?.edge === undefined ? undefined : flow.edges[popup.edge];
  function close() {
    show(undefined);
    warn('');
  }
  const attempt = record?.run.nodes.find((n) => n.nodeId === current?.id)?.attempts.at(-1);
  const transfers = record?.run.nodes
    .find((n) => n.nodeId === edge?.to)
    ?.attempts.flatMap((a) => a.command.input.upstream.filter((u) => u.nodeId === edge?.from));
  function del(ids: string[]) {
    if (record) return;
    if (edge)
      edit((d) => {
        d.edges.splice(popup!.edge!, 1);
      });
    else if (onDelete) onDelete(ids);
    else edit((d) => remove(d, ids));
    close();
  }
  function copy(ids: string[]) {
    if (record) return;
    edit((d) => duplicate(d, ids));
    close();
  }
  function add(at?: Point) {
    const r = area.current!.getBoundingClientRect();
    const location = rf.screenToFlowPosition(
      at ?? { x: r.left + r.width / 2, y: r.top + r.height / 2 },
    );
    const id = crypto.randomUUID();
    edit((d) => insert(d, id, { x: location.x - 130, y: location.y - 75 }));
    close();
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((e.target as HTMLElement).closest('input,textarea,select,dialog,button')) return;
      if (e.key === 'Escape') close();
      if (e.key === 'Enter' && selected.length === 1) open?.(selected[0]!);
      if (e.ctrlKey && e.key === 'd') {
        e.preventDefault();
        copy(selected);
      }
      if (e.key === 'Delete' || e.key === 'Backspace') del(selected);
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  useEffect(() => {
    const resize = new ResizeObserver(() => {
      close();
      if (!flow.view) void rf.fitView(fit);
    });
    resize.observe(area.current!);
    return () => resize.disconnect();
  }, [rf, !!flow.view, flow.nodes.length]);
  function menu(e: { preventDefault: () => void; clientX: number; clientY: number }, id?: string) {
    e.preventDefault();
    if (record) return;
    show({ menu: true, id, x: e.clientX, y: e.clientY });
  }
  const ids = current && !selected.includes(current.id) ? [current.id] : selected;
  const bounds = area.current?.getBoundingClientRect();
  const w = popup?.menu ? 164 : 266;
  const related = (input: boolean) =>
    flow.edges
      .filter((e) => (input ? e.to : e.from) === current?.id)
      .map((e) => label(flow, input ? e.from : e.to))
      .join('、') || '无';
  return (
    <div
      ref={area}
      className="canvas"
      onDoubleClickCapture={(e) => {
        // A selection change can briefly retarget the second click to the pane.
        if (!(e.target as Element).classList.contains('react-flow__pane')) return;
        const hit = Array.from(
          area.current!.querySelectorAll<HTMLElement>('.react-flow__node'),
        ).find((el) => {
          const r = el.getBoundingClientRect();
          return (
            e.clientX >= r.left &&
            e.clientX <= r.right &&
            e.clientY >= r.top &&
            e.clientY <= r.bottom
          );
        });
        if (hit?.dataset.id) open?.(hit.dataset.id);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') close();
      }}
    >
      <ReactFlow
        nodes={nodes}
        nodesDraggable={!record}
        nodesConnectable={!record}
        nodeTypes={nodeTypes}
        edges={flow.edges.map(({ from, to }, index) => ({
          id: from + ':' + to,
          source: from,
          target: to,
          markerEnd: { type: MarkerType.Arrow, color: '#afb6c2' },
          style: { stroke: index === popup?.edge ? '#68748a' : '#afb6c2', strokeWidth: 2 },
        }))}
        minZoom={0.15}
        maxZoom={2}
        defaultViewport={flow.view}
        fitView={!flow.view}
        fitViewOptions={fit}
        selectionMode={SelectionMode.Partial}
        selectionOnDrag={box}
        panOnDrag={box ? [1] : true}
        multiSelectionKeyCode={['Control', 'Meta']}
        deleteKeyCode={null}
        panOnScroll
        panOnScrollSpeed={1}
        zoomOnScroll={false}
        zoomOnPinch
        zoomActivationKeyCode={null}
        zoomOnDoubleClick={false}
        onNodesChange={(changes) => {
          if (changes.some((c) => c.type === 'position'))
            move((prev) => {
              const next = { ...prev };
              for (const c of changes)
                if (c.type === 'position') {
                  if (c.dragging && c.position) next[c.id] = c.position;
                  else delete next[c.id];
                }
              return next;
            });
          edit((d) => {
            for (const c of changes) {
              if (c.type === 'position' && !c.dragging && c.position)
                d.positions[c.id] = c.position;
              if (c.type === 'select') {
                const set = new Set(d.selection);
                if (c.selected) set.add(c.id);
                else set.delete(c.id);
                d.selection = [...set];
              }
            }
          });
        }}
        onMoveStart={close}
        onMoveEnd={(e, v) => {
          if (e)
            edit((d) => {
              d.view = v;
            });
        }}
        onNodeDragStart={close}
        onSelectionStart={close}
        onConnectStart={close}
        onConnect={({ source: from, target: to }) => {
          const edges = [...flow.edges, { from, to }];
          const problem = validate({ ...flow, edges }, true);
          if (problem) warn(problem);
          else
            edit((d) => {
              d.edges = edges;
            });
        }}
        onPaneClick={close}
        onPaneContextMenu={(e) => menu(e as React.MouseEvent)}
        onNodeContextMenu={(e, n) => menu(e, n.id)}
        onNodeDoubleClick={(_, n) => {
          close();
          open?.(n.id);
        }}
        onNodeClick={(e, n) => {
          if (e.ctrlKey || e.shiftKey || e.metaKey) return close();
          const r = e.currentTarget.getBoundingClientRect();
          show({
            id: n.id,
            x: r.right + 278 > innerWidth ? r.left - 278 : r.right + 12,
            y: r.top + r.height / 2 - 110,
          });
        }}
        onEdgeClick={(e, l) =>
          show({
            x: e.clientX,
            y: e.clientY,
            edge: flow.edges.findIndex((a) => a.from === l.source && a.to === l.target),
          })
        }
      />
      <div className="tools glass row">
        <button
          title="缩小"
          onClick={async () => {
            await rf.zoomOut();
            edit((d) => {
              d.view = rf.getViewport();
            });
          }}
        >
          <Minus />
        </button>
        <small>{Math.round(zoom * 100)}%</small>
        <button
          title="放大"
          onClick={async () => {
            await rf.zoomIn();
            edit((d) => {
              d.view = rf.getViewport();
            });
          }}
        >
          <Plus />
        </button>
        <button
          title="适应画布"
          onClick={() => {
            edit((d) => {
              delete d.view;
            });
            void rf.fitView(fit);
          }}
        >
          <Maximize />
        </button>
        <button
          title={box ? '平移' : '框选'}
          className={box ? 'selected' : ''}
          onClick={() => toggle(!box)}
        >
          {box ? <MousePointer2 /> : <SquareDashed />}
        </button>
        {!record && (
          <button title="新建节点" onClick={() => add()}>
            <Plus />
          </button>
        )}
      </div>
      {error && (
        <button role="alert" className="notice glass" onClick={close}>
          {error}
        </button>
      )}
      {popup && bounds && (
        <div
          className="popup glass"
          style={{
            width: w,
            left: Math.max(bounds.left + 5, Math.min(innerWidth - w - 8, popup.x)),
            top: Math.max(bounds.top + 4, Math.min(innerHeight - 250, popup.y)),
          }}
        >
          {popup.menu ? (
            <>
              {current ? (
                <>
                  {open && <button onClick={() => open(current.id)}>编辑节点</button>}
                  <button onClick={() => copy(ids)}>
                    <Copy />
                    复制节点
                  </button>
                  <button onClick={() => del(ids)}>
                    <Trash />
                    删除节点
                  </button>
                </>
              ) : (
                <button onClick={() => add(popup)}>
                  <Plus />
                  添加节点
                </button>
              )}
            </>
          ) : current ? (
            <>
              <div className="row summaryTitle">
                <strong className="clip">{current.role || '未命名'}</strong>
                <small>模拟 Worker</small>
              </div>
              {record && (
                <div>
                  {status[record.run.nodes.find((n) => n.nodeId === current.id)!.status]}　
                  {duration(attempt)}
                </div>
              )}
              <p>{(outcome(attempt) ?? current.instructions) || '尚未填写指令'}</p>
              <div className="clip">上游　{related(true)}</div>
              <div className="clip">下游　{related(false)}</div>
              {!record && <div>状态　待执行</div>}
            </>
          ) : edge ? (
            <>
              {label(flow, edge.from)} → {label(flow, edge.to)}
              {record ? (
                <div className="transfer">
                  {transfers?.length
                    ? transfers.map((t, i) => (
                        <pre key={i}>
                          {t.attemptId}
                          {'\n'}
                          {t.text}
                        </pre>
                      ))
                    : '尚未传递'}
                </div>
              ) : (
                <button onClick={() => del([])}>断开连接</button>
              )}
            </>
          ) : null}
        </div>
      )}
    </div>
  );
}
