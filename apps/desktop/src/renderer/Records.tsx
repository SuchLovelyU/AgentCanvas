import { FileStrip } from './Attachments';
import { useLabels } from './language';
import { agents } from '../shared/model';
import { interactions } from './Configuration';
import { useWindows, WindowContent } from './Windows';
import { atCursor, Timeline } from './Timeline';
import { Play } from 'lucide-react';
import { useState } from 'react';
import { produce } from 'immer';
import { FileText, Workflow, Square, RotateCcw, CircleCheck, Clock, CircleX } from 'lucide-react';
import { label } from '../shared/graph';
import type { RecordView } from '../shared/records';
import { status, describe, time, duration, outcome, title } from './events';
import { Canvas } from './Canvas';
import { PanelLeft, ArrowLeft, ChevronDown } from 'lucide-react';
import { Avatar } from './ui';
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
  const tr = useLabels();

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
      title={new Date(run.createdAt).toLocaleString() + '　' + tr(status[run.status])}
      className={'log ' + (active ? 'picked' : '')}
    >
      <Icon size={14} />
      <span className="clip">{title(item)}</span>
      <i />
      <small>
        {run.endedAt
          ? time(run.createdAt).slice(0, 5)
          : item.archived
            ? tr('已中断')
            : tr(status[run.status])}
      </small>
    </button>
  );
}
function Detail({ item, id }: { item: RecordView; id: string }) {
  const tr = useLabels();

  const n = item.run.nodes.find((n) => n.nodeId === id)!;
  const role = item.flow.nodes.find((x) => x.id === id)!;
  return (
    <div className="scroll">
      <article className="runDetail">
        <div>
          <h2 className="row">
            <Avatar icon={role.icon} />
            {role.role}
          </h2>
          <p>
            {tr(agents[role.agent ?? 'mock'] ?? '')}　{tr('模拟运行')}　{tr(status[n.status] ?? '')}
            　{tr('只读')}
          </p>
          <h3>{tr('角色指令')}</h3>
          <pre>{role.instructions}</pre>
          {role.expectedOutput && (
            <>
              <h3>{tr('预期输出')}</h3>
              <pre>{role.expectedOutput}</pre>
            </>
          )}
        </div>
        <div>
          {!n.attempts.length && <p>{tr('尚未执行')}</p>}
          {n.attempts.map(({ command: c, ...a }, i) => (
            <div key={c.attemptId}>
              <h3>
                {tr('尝试')} {i + 1}　{tr(status[a.status] ?? '')}　{duration({ ...a, command: c })}
              </h3>
              <small>
                {c.attemptId}　{time(a.dispatchedAt)} {a.endedAt && '至 ' + time(a.endedAt)}
              </small>
              {c.input.task && (
                <>
                  <h4>{tr('原始输入')}</h4>
                  <pre>{c.input.task}</pre>
                  <FileStrip files={c.input.attachments} />
                </>
              )}
              {c.input.upstream.map((u) => (
                <div key={u.attemptId}>
                  <h4>
                    {label(item.flow, u.nodeId)}　{tr(interactions[u.kind ?? 'data'] ?? '')}　
                    {u.attemptId}
                  </h4>
                  <pre>{u.text}</pre>
                </div>
              ))}
              <h4>{a.status === 'failed' ? tr('错误') : tr('输出')}</h4>
              <pre>{outcome({ ...a, command: c }) ?? status[a.status]}</pre>
            </div>
          ))}
        </div>
      </article>
    </div>
  );
}
function Report({ item, open }: { item: RecordView; open: (id: string) => void }) {
  const tr = useLabels();

  const { run, flow } = item;
  return (
    <div className="scroll">
      <article>
        <h2>{tr('执行结果')}</h2>
        {run.nodes
          .filter((n) => !flow.edges.some((e) => e.from === n.nodeId) || n.status === 'failed')
          .map((n) => (
            <div key={n.nodeId}>
              <h3>{label(flow, n.nodeId)}</h3>
              <pre>{outcome(n.attempts.at(-1)) ?? status[n.status]}</pre>
            </div>
          ))}
        <h2>{tr('执行事件')}</h2>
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
                {id && <button onClick={() => open(id)}>{tr('查看节点')}</button>}
              </div>
              {a && (
                <details>
                  <summary>{tr('实际输入')}</summary>
                  <pre>
                    {[
                      ...(a.command.input.task ? [a.command.input.task] : []),
                      ...(a.command.input.attachments ?? []).map((file) => file.name),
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
  const tr = useLabels();

  const { flow, run } = item;
  const [view, setView] = useState(() => ({
    ...flow,
    selection: [] as string[],
    view: undefined as typeof flow.view,
  }));
  const [cursor, seek] = useState<number>();
  const frame = cursor === undefined ? item : atCursor(item, cursor);
  const [text, report] = useState(false);
  const { windows, show } = useWindows<{ kind: 'detail'; key: string }>();
  const open = (id: string) => show({ kind: 'detail', key: id }, label(flow, id) + '  运行详情');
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
      {windows.map(({ key, target }) => (
        <WindowContent key={key} target={target}>
          {() => <Detail item={item} id={key} />}
        </WindowContent>
      ))}
      <div className={'stage history' + (text ? ' reportView' : '')}>
        <div className="canvasHeader row recordBar">
          <button className="float" title={tr('切换侧栏')} onClick={toggle}>
            <PanelLeft />
          </button>
          <div className="float row flowTitle">
            <button className="crumb" title={'返回 ' + flow.name} onClick={back}>
              <ArrowLeft />
              <span className="clip">{flow.name}</span>
            </button>
            <button className="taskTitle" popoverTarget="taskInput" title={tr('查看本次输入')}>
              <b className="clip">{title(item)}</b>
              <ChevronDown size={14} />
            </button>
            <small className={cursor === undefined && run.status === 'succeeded' ? 'complete' : ''}>
              {cursor !== undefined
                ? tr('回放中')
                : item.archived && !run.endedAt
                  ? tr('已中断')
                  : tr(status[run.status])}
            </small>
            <small>
              {done} / {run.nodes.length}
            </small>
          </div>
          <i />
          {!item.archived && run.status === 'running' && (
            <button className="float replay" disabled={busy} onClick={() => control()}>
              <Square />
              {tr('取消任务')}
            </button>
          )}
          {!text && run.status === 'succeeded' && cursor === undefined && (
            <button className="float replay" onClick={() => seek(0)}>
              <Play />
              {tr('回放')}
            </button>
          )}
          <div className="float modes row" role="group" aria-label={tr('记录视图')}>
            <span className="modeSlider" aria-hidden="true" />
            <button aria-pressed={!text} onClick={() => report(false)}>
              <Workflow />
              {tr('画布')}
            </button>
            <button
              aria-pressed={text}
              onClick={() => {
                seek(undefined);
                report(true);
              }}
            >
              <FileText />
              {tr('文字复盘')}
            </button>
          </div>
        </div>
        <div popover="auto" id="taskInput" className="glass input">
          <small>{tr('本次输入')}</small>
          <div>{run.workflow.task}</div>
          <FileStrip files={flow.attachments} />
        </div>
        <div className="recordAlerts">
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
                <div className="float row retry" key={n.nodeId}>
                  {label(flow, n.nodeId)}　{tr('首次模拟执行失败')}
                  <button disabled={busy} onClick={() => control(n.nodeId)}>
                    <RotateCcw />
                    {tr('重试')}
                  </button>
                </div>
              ))}
        </div>
        {text ? (
          <Report item={item} open={open} />
        ) : (
          <>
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
          </>
        )}
      </div>
    </>
  );
}
