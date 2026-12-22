import { useLabels } from './language';
import { agents } from '../shared/model';
import { interactions, kinds } from './Configuration';
import type { Link, Interaction } from '@agentcanvas/engine';
import type { NodeRun } from '@agentcanvas/engine';
import type { RecordView } from '../shared/records';
import { status, duration, outcome } from './events';
import { useState, useRef, useEffect } from 'react';
import {
  ReactFlow,
  Background,
  Handle,
  Position,
  MarkerType,
  ReactFlowProvider,
  useReactFlow,
  useUpdateNodeInternals,
  useViewport,
  type NodeProps,
  type Node,
  SelectionMode,
} from '@xyflow/react';
import { Maximize, Plus, Minus, Copy, Trash, SquareDashed, MousePointer2 } from 'lucide-react';
import { Avatar, WorkerLabel } from './ui';
import type { Pipeline, Role } from '../shared/model';
import { duplicate, remove, validate, label, type Edit, type Point } from '../shared/graph';
type CardNode = Node<Role & { index: number; result?: NodeRun }, 'card'>;
function Card({ id, data, selected }: NodeProps<CardNode>) {
  const tr = useLabels();

  const refresh = useUpdateNodeInternals();
  useEffect(() => {
    refresh(id);
  }, [id, data.originalInput, refresh]);
  const result = data.result;
  const attempt = result?.attempts.at(-1);
  let summary = outcome(attempt);
  if (summary && attempt?.result?.type === 'succeeded' && attempt.command.input.outputs?.length) {
    try {
      summary = JSON.parse(summary).result;
    } catch {
      summary = data.summary;
    }
  }
  return (
    <div
      className={
        'card nodeSurface icon' +
        data.icon +
        ' ' +
        (result?.status ?? '') +
        ' ' +
        (selected ? 'chosen' : '')
      }
    >
      {!data.originalInput && <Handle type="target" position={Position.Left} />}
      <div className="row nodeTitle">
        <Avatar icon={data.icon} />
        <b className="clip">{data.role || '未命名'}</b>
        <i />
        <small>{String(data.index + 1).padStart(2, '0')}</small>
      </div>
      <p className="clip">
        {attempt?.result?.type === 'failed'
          ? tr('模拟执行失败')
          : (summary?.split('\n')[1] ?? summary ?? data.summary)}
      </p>
      <div className="row foot">
        <WorkerLabel agent={data.agent} />
        <i />
        <span>{result ? tr(status[result.status]) : tr('待执行')}</span>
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
  onAdd?: (at: Point) => void;
  onDelete?: (ids: string[]) => void;
};
const boardFit = {
  padding: { top: '82px', bottom: '176px', left: '28px', right: '28px' },
  maxZoom: 1.1,
} as const;
const historyFit = {
  padding: { top: '86px', bottom: '68px', left: '28px', right: '28px' },
  maxZoom: 1.1,
} as const;
export function Canvas(props: Props) {
  return (
    <ReactFlowProvider>
      <Board {...props} />
    </ReactFlowProvider>
  );
}
function Board({ flow, edit, open, onDelete, onAdd, record }: Props) {
  const tr = useLabels();

  const fit = record ? historyFit : boardFit;
  const area = useRef<HTMLDivElement>(null);
  const rf = useReactFlow();
  const { zoom } = useViewport();
  const [popup, show] = useState<Point & { id?: string; menu?: boolean; edge?: number }>();
  const [error, warn] = useState('');
  const [box, toggle] = useState(false);
  // Keep intermediate drag frames local. Persist only the final positions.
  const [moving, move] = useState<Record<string, Point>>({});
  const [sizes, setSizes] = useState<Record<string, CardNode['measured']>>({});
  const selected = flow.selection ?? [];
  const nodes: CardNode[] = flow.nodes.map((n, index) => ({
    id: n.id,
    type: 'card',
    // Keep dimensions on controlled updates so React Flow never hides cards to remeasure.
    measured: sizes[n.id],
    dragging: !!moving[n.id],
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
  function add(at: Point) {
    const location = rf.screenToFlowPosition(at);
    onAdd?.({ x: location.x - 130, y: location.y - 75 });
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
  const w = popup?.menu ? 164 : edge ? 318 : 266;
  const related = (input: boolean) =>
    input && current?.originalInput
      ? tr('原始输入')
      : flow.edges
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
        edges={flow.edges.map(({ from, to, kind = 'data' }, index) => ({
          id: from + ':' + to,
          source: from,
          target: to,
          label: tr(interactions[kind]),
          labelStyle: { fill: '#59667b', fontSize: 11 },
          labelBgPadding: [7, 4],
          labelBgBorderRadius: 10,
          labelBgStyle: { fill: '#fff', stroke: '#e1e6ef' },
          markerEnd: { type: MarkerType.Arrow, color: '#afb6c2' },
          style: {
            strokeDasharray:
              kind === 'sequence' ? '5 5' : kind === 'review' ? '9 4 2 4' : undefined,
            stroke: index === popup?.edge ? '#68748a' : '#afb6c2',
            strokeWidth: 2,
          },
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
          const dimensions = changes.filter((c) => c.type === 'dimensions');
          if (dimensions.length)
            setSizes((prev) => {
              const next = { ...prev };
              for (const c of dimensions) if (c.dimensions) next[c.id] = c.dimensions;
              return next;
            });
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
          if (
            !changes.some(
              (c) => c.type === 'select' || (c.type === 'position' && !c.dragging && c.position),
            )
          )
            return;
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
          const allowed = flow.nodes.find((n) => n.id === to)?.accepts ?? kinds;
          const kind = kinds.find((k) => allowed.includes(k));
          if (!kind) return warn('目标节点没有开放交互');
          const edges = [...flow.edges, { from, to, kind }];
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
      >
        <Background gap={20} size={1} color="#cbd0da" />
      </ReactFlow>
      <div className="tools glass row">
        <button
          title={tr('缩小')}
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
          title={tr('放大')}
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
          title={tr('适应画布')}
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
          title={box ? tr('平移') : tr('框选')}
          className={box ? 'selected' : ''}
          onClick={() => toggle(!box)}
        >
          {box ? <MousePointer2 /> : <SquareDashed />}
        </button>
      </div>
      {error && (
        <button role="alert" className="notice glass" onClick={close}>
          {error}
        </button>
      )}
      {popup && bounds && (
        <div
          className={'popup glass' + (edge ? ' linkPanel' : '')}
          style={{
            width: w,
            left: Math.max(bounds.left + 5, Math.min(innerWidth - w - 8, popup.x)),
            top: Math.max(bounds.top + 4, Math.min(innerHeight - (edge ? 370 : 250), popup.y)),
          }}
        >
          {popup.menu ? (
            <>
              {current ? (
                <>
                  {open && <button onClick={() => open(current.id)}>{tr('编辑节点')}</button>}
                  <button onClick={() => copy(ids)}>
                    <Copy />
                    {tr('复制节点')}
                  </button>
                  <button onClick={() => del(ids)}>
                    <Trash />
                    {tr('删除节点')}
                  </button>
                </>
              ) : (
                <button onClick={() => add(popup)}>
                  <Plus />
                  {tr('添加节点')}
                </button>
              )}
            </>
          ) : current ? (
            <>
              <div className="row summaryTitle">
                <strong className="clip">{current.role || '未命名'}</strong>
                <small>{tr(agents[current.agent ?? 'mock'] ?? '')}</small>
              </div>
              {record && (
                <div>
                  {tr(status[record.run.nodes.find((n) => n.nodeId === current.id)!.status] ?? '')}
                  　{duration(attempt)}
                </div>
              )}
              <p>{(outcome(attempt) ?? current.instructions) || '尚未填写指令'}</p>
              <div className="clip">
                {tr('上游')}　{related(true)}
              </div>
              <div className="clip">
                {tr('下游')}　{related(false)}
              </div>
              {!record && <div>{tr('状态　待执行')}</div>}
            </>
          ) : edge ? (
            <>
              <strong>
                {label(flow, edge.from)} → {label(flow, edge.to)}
              </strong>
              <LinkSettings
                edge={edge}
                flow={flow}
                readonly={!!record}
                update={(next) =>
                  edit((d) => {
                    d.edges[popup!.edge!] = next;
                  })
                }
              />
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
                    : edge.kind === 'sequence'
                      ? tr('仅等待完成')
                      : tr('尚未传递')}
                </div>
              ) : (
                <button onClick={() => del([])}>{tr('断开连接')}</button>
              )}
            </>
          ) : null}
        </div>
      )}
    </div>
  );
}

function LinkSettings({
  edge,
  flow,
  readonly,
  update,
}: {
  edge: Link;
  flow: Pipeline;
  readonly: boolean;
  update: (link: Link) => void;
}) {
  const tr = useLabels();

  const source = flow.nodes.find((n) => n.id === edge.from)!;
  const target = flow.nodes.find((n) => n.id === edge.to)!;
  const kind = edge.kind ?? 'data';
  const fields = edge.fields ?? ['result'];
  const choices = ['result', ...(source.outputs ?? []).map((f) => f.name)];
  function switchKind(next: Interaction) {
    update({
      ...edge,
      kind: next,
      fields:
        next === 'sequence'
          ? []
          : next === 'review' || !fields.length
            ? [...new Set(['result', ...fields])]
            : fields,
    });
  }
  return (
    <>
      <div className="row edgeKinds">
        {kinds.map((k) => (
          <button
            key={k}
            aria-pressed={kind === k}
            disabled={readonly || (!!target.accepts && !target.accepts.includes(k))}
            onClick={() => switchKind(k)}
          >
            {tr(interactions[k] ?? '')}
          </button>
        ))}
      </div>
      {kind === 'sequence' ? (
        <small>{tr('等待上游成功，不传递输出')}</small>
      ) : (
        <>
          <small>{tr('传递字段')}</small>
          {choices.map((k) => (
            <label key={k} className="row">
              <input
                type="checkbox"
                checked={fields.includes(k)}
                disabled={
                  readonly ||
                  (kind === 'review' && k === 'result') ||
                  (fields.length === 1 && fields.includes(k))
                }
                onChange={() =>
                  update({
                    ...edge,
                    kind,
                    fields: fields.includes(k) ? fields.filter((a) => a !== k) : [...fields, k],
                  })
                }
              />
              {k === 'result' ? tr('最终结果') : k}
            </label>
          ))}
        </>
      )}
    </>
  );
}
