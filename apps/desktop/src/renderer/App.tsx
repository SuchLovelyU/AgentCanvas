import { ResizableSidebar } from './ResizableSidebar';
import { RecordPage } from './Records';
import { useRuns } from './useRuns';
import { useState, useEffect, type ComponentProps } from 'react';
import { produce } from 'immer';
import { Lock, Plus, Play, ArrowUp } from 'lucide-react';
import { Brand, Toggle } from './ui';
import { Canvas } from './Canvas';
import { Navigation, Editor, Library, Tabs, Prompt, type Ask } from './Workspace';
import { focus, dismiss, type Space, type Change } from '../shared/space';
import { insert, remove, type Edit } from '../shared/graph';
import './workspace.css';
export function App({ start }: { start: Space }) {
  const [s, set] = useState(start);
  const [error, fail] = useState(false);
  const [prompt, show] = useState<ComponentProps<typeof Prompt>>();
  const ask: Ask = (text, choices, value, onName) =>
    show({ text, choices, value, onName, close: () => show(undefined) });
  const change: Change = (fn) => set((prev) => produce(prev, fn));
  useEffect(() => {
    let active = true;
    window.studio.save(s).then(
      () => {
        if (active) fail(false);
      },
      () => {
        if (active) fail(true);
      },
    );
    return () => {
      active = false;
    };
  }, [s]);
  const flow = s.flows.find((p) => p.id === s.current)!;
  const edit: Edit = (fn) =>
    change((d) => {
      fn(d.flows.find((p) => p.id === flow.id)!);
    });
  const select = (id: string) =>
    change((d) => {
      d.current = id;
      d.active = '';
    });
  const active = s.tabs.find((t) => t.key === s.active);
  const toggle = () =>
    change((d) => {
      d.hidden = !d.hidden;
    });
  const runs = useRuns(s, change, ask);
  const common = { s, change, ask, toggle };
  function del(ids: string[]) {
    const keys = ids.map((id) => flow.id + ':' + id);
    const drop = () =>
      change((d) => {
        for (const key of keys) dismiss(d, key);
        remove(d.flows.find((p) => p.id === flow.id)!, ids);
      });
    if (s.tabs.some((t) => keys.includes(t.key) && t.draft))
      ask('删除节点并放弃未保存的修改？', { 删除: drop });
    else drop();
  }
  return (
    <>
      <Brand />
      <main>
        {!s.hidden && (
          <ResizableSidebar
            width={s.sidebarWidth}
            commit={(width) =>
              change((d) => {
                d.sidebarWidth = width;
              })
            }
          >
            <Navigation records={runs.links} {...common} select={select} />
          </ResizableSidebar>
        )}
        <section>
          {error && <div role="alert">保存失败，请检查用户数据目录的写入权限与剩余空间。</div>}
          {runs.message && (
            <button role="alert" className="message" onClick={() => runs.notify('')}>
              {runs.message}
            </button>
          )}
          {runs.item ? (
            <RecordPage
              key={runs.item.id}
              item={runs.item}
              toggle={toggle}
              back={() => select(flow.id)}
            />
          ) : (
            <>
              {(s.tabs.length > 0 || s.active === 'library') && <Tabs {...common} flow={flow} />}
              {active ? (
                <Editor key={active.key} {...common} t={active} />
              ) : s.active === 'library' ? (
                <Library {...common} flow={flow} />
              ) : (
                <>
                  <div className="bar row">
                    <Toggle click={toggle} />
                    <b className="clip">{flow.name}</b>
                    <small>{flow.nodes.length} 个节点</small>
                    <i />
                    <small>本地草稿</small>
                    <button
                      onClick={() =>
                        edit((d) => {
                          insert(d, crypto.randomUUID(), {
                            x: Math.max(-340, ...Object.values(d.positions).map((p) => p.x)) + 340,
                            y: 144,
                          });
                          delete d.view;
                        })
                      }
                    >
                      <Plus />
                      添加节点
                    </button>
                    <button className="primary" disabled={runs.busy} onClick={runs.submit}>
                      <Play />
                      模拟运行
                    </button>
                  </div>
                  <div className="stage">
                    <Canvas
                      key={flow.id}
                      flow={flow}
                      edit={edit}
                      open={(id) => change((d) => focus(d, flow.id, id))}
                      onDelete={del}
                    />
                    <div className="composer glass">
                      <textarea
                        aria-label="全局任务"
                        placeholder="输入全局任务"
                        value={flow.task}
                        onChange={(e) => {
                          const t = e.target.value;
                          edit((d) => {
                            d.task = t;
                          });
                        }}
                      />
                      <small className="row">
                        <Lock />
                        无文件访问
                        <i />
                        <select
                          aria-label="模拟场景"
                          value={runs.fault}
                          onChange={(e) => runs.inject(e.target.value)}
                        >
                          <option value="">正常执行</option>
                          {flow.nodes.map((n) => (
                            <option key={n.id} value={n.id}>
                              {n.role}首次失败
                            </option>
                          ))}
                        </select>
                        <button
                          title="提交模拟任务"
                          disabled={runs.busy}
                          className="send"
                          onClick={runs.submit}
                        >
                          <ArrowUp />
                        </button>
                      </small>
                    </div>
                  </div>
                </>
              )}
            </>
          )}
        </section>
      </main>
      {prompt && <Prompt {...prompt} />}
    </>
  );
}
