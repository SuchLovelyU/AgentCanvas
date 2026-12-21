import { atCursor, Timeline } from './Timeline';
import { Play } from 'lucide-react';
import { useState } from 'react';
import { produce } from 'immer';
import {
  FileText,
  Workflow,
  X,
  Square,
  RotateCcw,
  CircleCheck,
  Clock,
  CircleX,
} from 'lucide-react';
import { label } from '../shared/graph';
import type { RecordView } from '../shared/records';
import { status, describe, time, duration, outcome, title } from './events';
import { Canvas } from './Canvas';
import { Toggle } from './ui';
import './records.css';
export function RecordLink({
  item,
  click,
  active,
}: {
  item: RecordView;
  click: () => void;
  active: boolean;
}) {
  const { run } = item;
  const Icon =
    run.status === 'succeeded'
      ? CircleCheck
      : run.status === 'failed' || run.status === 'cancelled'
        ? CircleX
        : Clock;
  return (
    <button
      onClick={click}
      title={new Date(run.createdAt).toLocaleString() + '　' + status[run.status]}
      className={'log ' + (active ? 'picked' : '')}
    >
      <Icon size={14} />
      <span className="clip">{title(item)}</span>
      <i />
      <small>
        {run.endedAt
          ? time(run.createdAt).slice(0, 5)
          : item.archived
            ? '已中断'
            : status[run.status]}
      </small>
    </button>
  );
}
function Detail({ item, id }: { item: RecordView; id: string }) {
  const n = item.run.nodes.find((n) => n.nodeId === id)!;
  const role = item.flow.nodes.find((x) => x.id === id)!;
  return (
    <div className="scroll">
      <article>
        <h2>{role.role}</h2>
        <p>模拟 Worker　{status[n.status]}　只读</p>
        <h3>角色指令</h3>
        <pre>{role.instructions}</pre>
        {role.expectedOutput && (
          <>
            <h3>预期输出</h3>
            <pre>{role.expectedOutput}</pre>
          </>
        )}
        {!n.attempts.length && <p>尚未执行</p>}
        {n.attempts.map(({ command: c, ...a }, i) => (
          <div key={c.attemptId}>
            <h3>
              第 {i + 1} 次尝试　{status[a.status]}　{duration({ ...a, command: c })}
            </h3>
            <small>
              {c.attemptId}　{time(a.dispatchedAt)} {a.endedAt && '至 ' + time(a.endedAt)}
            </small>
            <h4>全局任务</h4>
            <pre>{c.input.task}</pre>
            {c.input.upstream.map((u) => (
              <div key={u.attemptId}>
                <h4>
                  {label(item.flow, u.nodeId)}　{u.attemptId}
                </h4>
                <pre>{u.text}</pre>
              </div>
            ))}
            <h4>{a.status === 'failed' ? '错误' : '输出'}</h4>
            <pre>{outcome({ ...a, command: c }) ?? status[a.status]}</pre>
          </div>
        ))}
      </article>
    </div>
  );
}
function Report({ item, open }: { item: RecordView; open: (id: string) => void }) {
  const { run, flow } = item;
  return (
    <div className="scroll">
      <article>
        <h2>执行结果</h2>
        {run.nodes
          .filter((n) => !flow.edges.some((e) => e.from === n.nodeId) || n.status === 'failed')
          .map((n) => (
            <div key={n.nodeId}>
              <h3>{label(flow, n.nodeId)}</h3>
              <pre>{outcome(n.attempts.at(-1)) ?? status[n.status]}</pre>
            </div>
          ))}
        <h2>执行事件</h2>
        {item.events.map((e) => {
          const id = 'nodeId' in e ? e.nodeId : e.type === 'report' ? e.report.nodeId : undefined;
          const a =
            e.type === 'dispatched'
              ? run.nodes
                  .find((n) => n.nodeId === id)
                  ?.attempts.find((a) => a.command.attemptId === e.attemptId)
              : undefined;
          return (
            <div key={e.cursor} className="event">
              <div className="row">
                <small>
                  {e.cursor}　{time(e.at)}
                </small>
                <span>{describe(item, e)}</span>
                <i />
                {id && <button onClick={() => open(id)}>查看节点</button>}
              </div>
              {a && (
                <details>
                  <summary>实际输入</summary>
                  <pre>
                    {[
                      a.command.input.task,
                      ...a.command.input.upstream.map((u) => u.attemptId + '\n' + u.text),
                    ].join('\n\n')}
                  </pre>
                </details>
              )}
              {e.type === 'report' && e.report.type === 'succeeded' && <pre>{e.report.text}</pre>}
            </div>
          );
        })}
      </article>
    </div>
  );
}
export function RecordPage({
  item,
  toggle,
  back,
}: {
  item: RecordView;
  toggle: () => void;
  back: () => void;
}) {
  const { flow, run } = item;
  const [view, setView] = useState(() => ({
    ...flow,
    selection: [] as string[],
    view: undefined as typeof flow.view,
  }));
  const [cursor, seek] = useState<number>();
  const frame = cursor === undefined ? item : atCursor(item, cursor);
  const [text, report] = useState(false);
  const [tabs, set] = useState<string[]>([]);
  const [node, choose] = useState('');
  const open = (id: string) => {
    if (!tabs.includes(id)) set([...tabs, id]);
    seek(undefined);
    choose(id);
  };
  const [busy, wait] = useState(false);
  const [error, fail] = useState(false);
  async function control(node?: string) {
    if (busy) return;
    wait(true);
    fail(false);
    const args = { command: crypto.randomUUID(), id: item.id };
    try {
      await window.studio.control(
        node ? { ...args, type: 'retry', node } : { ...args, type: 'cancel' },
      );
    } catch {
      fail(true);
    } finally {
      wait(false);
    }
  }
  const done = frame.run.nodes.filter((n) => n.status === 'succeeded').length;
  return (
    <>
      {tabs.length > 0 && (
        <nav className="tabs row">
          <button className={!node ? 'picked' : ''} onClick={() => choose('')}>
            {title(item)}
          </button>
          {tabs.map((id) => (
            <div key={id} className={'row ' + (node === id ? 'picked' : '')}>
              <button onClick={() => open(id)}>{label(flow, id)}</button>
              <button
                title="关闭详情"
                onClick={() => {
                  if (node === id) choose('');
                  set(tabs.filter((x) => x !== id));
                }}
              >
                <X size={13} />
              </button>
            </div>
          ))}
        </nav>
      )}
      <div className="bar row recordBar">
        <Toggle click={toggle} />
        <button className="crumb" onClick={back}>
          <Workflow />
          <span className="clip">{flow.name}</span>
        </button>
        <b className="clip">{title(item)}</b>
        <small className={cursor === undefined && run.status === 'succeeded' ? 'complete' : ''}>
          {cursor !== undefined
            ? '回放中'
            : item.archived && !run.endedAt
              ? '已中断'
              : status[run.status]}
        </small>
        <small>
          {done} / {run.nodes.length}
        </small>
        <i />
        {!item.archived && run.status === 'running' && (
          <button disabled={busy} onClick={() => control()}>
            <Square />
            取消任务
          </button>
        )}
        {!node && !text && run.status === 'succeeded' && cursor === undefined && (
          <button className="glass replay" onClick={() => seek(0)}>
            <Play />
            回放
          </button>
        )}
        {!node && (
          <div className="modes row">
            <button className={!text ? 'picked' : ''} onClick={() => report(false)}>
              <Workflow />
              画布
            </button>
            <button
              className={text ? 'picked' : ''}
              onClick={() => {
                seek(undefined);
                report(true);
              }}
            >
              <FileText />
              文字复盘
            </button>
          </div>
        )}
      </div>
      {(error || item.saveError) && (
        <div role="alert">
          {item.saveError ? '记录写入失败，请检查磁盘空间' : '操作失败，请检查任务状态'}
        </div>
      )}
      {!item.archived &&
        !['cancelled', 'cancelling'].includes(run.status) &&
        run.nodes
          .filter((n) => n.status === 'failed')
          .map((n) => (
            <div className="input row" key={n.nodeId}>
              {label(flow, n.nodeId)}　首次模拟执行失败
              <button disabled={busy} onClick={() => control(n.nodeId)}>
                <RotateCcw />
                重试
              </button>
            </div>
          ))}
      {node ? (
        <Detail key={node} item={item} id={node} />
      ) : (
        <>
          <div className="input row">
            <small>本次输入</small>
            <span>{run.workflow.task}</span>
          </div>
          {text ? (
            <Report item={item} open={open} />
          ) : (
            <div className="stage history">
              <Canvas
                flow={view}
                edit={(fn) => setView((prev) => produce(prev, fn))}
                record={frame}
                open={open}
              />
              {cursor !== undefined && (
                <Timeline
                  cursor={cursor}
                  seek={seek}
                  max={item.events.length}
                  exit={() => seek(undefined)}
                />
              )}
            </div>
          )}
        </>
      )}
    </>
  );
}
