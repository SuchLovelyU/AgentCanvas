import { Preferences } from './Preferences';
import { labels, Language, languageOf } from './language';
import { Resources } from './Configuration';
import { Utilities, type Utility } from './Utilities';
import { SimulationMenu } from './SimulationMenu';
import { ResizableSidebar } from './ResizableSidebar';
import { RecordPage } from './Records';
import { useRuns } from './useRuns';
import { useState, useEffect, type ComponentProps } from 'react';
import { produce } from 'immer';
import { Composer } from './Attachments';
import { Plus, PanelLeft } from 'lucide-react';
import { Brand } from './ui';
import { Canvas } from './Canvas';
import { Navigation, Editor, Library, AddNode, Prompt, type Ask } from './Workspace';
import { dismiss, type Space, type Change } from '../shared/space';
import { insert, remove, type Point, type Edit } from '../shared/graph';
import './workspace.css';
import { useWindows, WindowContent } from './Windows';
type Panel =
  | { key: string; kind: 'settings' }
  | { key: string; kind: 'resources' }
  | { key: string; kind: 'library' }
  | { key: string; kind: 'editor' }
  | { key: string; kind: 'add'; owner: string; at?: Point };
export function App({ start }: { start: Space }) {
  const [s, set] = useState(() => ({
    ...start,
    active:
      start.active === 'library' || start.tabs.some((t) => t.key === start.active)
        ? ''
        : start.active,
  }));
  const [utility, setUtility] = useState<Exclude<Utility, 'settings'>>();
  const { windows, show: openWindow } = useWindows<Panel>();
  const language = languageOf(s.language);
  const tr = labels(language);
  function showUtility(panel?: Utility) {
    if (panel === 'settings') openWindow({ key: 'settings', kind: 'settings' }, '设置');
    else setUtility(panel);
  }
  useEffect(() => {
    document.documentElement.lang = language;
    for (const w of windows)
      if (!w.target.closed) w.target.document.documentElement.lang = language;
  }, [windows, language]);
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        !(e.ctrlKey || e.metaKey) ||
        e.altKey ||
        e.shiftKey ||
        e.isComposing ||
        document.querySelector('dialog[open]')
      )
        return;
      if (e.key.toLowerCase() === 'k' || e.key === ',') {
        e.preventDefault();
        document.querySelector<HTMLElement>(':popover-open')?.hidePopover();
        showUtility(e.key === ',' ? 'settings' : 'search');
      }
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [windows]);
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
  function editor(owner: string, node: string) {
    const key = owner + ':' + node;
    change((d) => {
      if (!d.tabs.some((t) => t.key === key)) d.tabs.push({ key, owner, node });
    });
    openWindow({ kind: 'editor', key }, owner === 'library' ? tr('模板编辑') : tr('节点编辑'));
  }
  function add(at?: Point) {
    openWindow({ kind: 'add', key: 'add:' + flow.id, owner: flow.id, at }, '添加节点');
  }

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
    <Language.Provider value={language}>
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
            <Navigation
              library={() => openWindow({ key: 'library', kind: 'library' }, '节点库')}
              showUtility={showUtility}
              resources={() =>
                openWindow({ key: 'resources', kind: 'resources' }, 'Skill 与 MCP 库')
              }
              records={runs.links}
              {...common}
              select={select}
            />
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
            <div className="stage">
              <Canvas
                key={flow.id}
                flow={flow}
                edit={edit}
                open={(id) => editor(flow.id, id)}
                onAdd={add}
                onDelete={del}
              />
              <div className="canvasHeader row">
                <button className="float" title={tr('切换侧栏')} onClick={toggle}>
                  <PanelLeft />
                </button>
                <div className="float flowTitle row">
                  <b className="clip">{flow.name}</b>
                  <small>
                    {flow.nodes.length} {' ' + tr('个节点')}
                  </small>
                </div>
                <i />
                <button
                  className="float"
                  title={tr('添加节点')}
                  aria-label={tr('添加节点')}
                  onClick={() => add()}
                >
                  <Plus size={21} />
                </button>
              </div>
              <Composer
                key={'composer:' + flow.id}
                flow={flow}
                edit={edit}
                busy={runs.busy}
                submit={runs.submit}
              >
                <SimulationMenu nodes={flow.nodes} value={runs.fault} choose={runs.inject} />
              </Composer>
            </div>
          )}
        </section>
      </main>
      {windows.map((panel) => {
        const { key, target } = panel;
        const tab = s.tabs.find((t) => t.key === key);
        if (panel.kind === 'editor' && !tab) return null;
        return (
          <WindowContent key={key} target={target}>
            {(ask) => {
              if (panel.kind === 'settings')
                return <Preferences space={s} change={change} target={target} />;
              if (panel.kind === 'resources') return <Resources />;
              if (panel.kind === 'library')
                return (
                  <Library
                    items={s.library}
                    ask={ask}
                    change={change}
                    edit={(id) => editor('library', id)}
                  />
                );
              if (panel.kind === 'editor')
                return <Editor s={s} t={tab!} change={change} ask={ask} target={target} />;
              const owner = s.flows.find((f) => f.id === panel.owner)!;
              return (
                <AddNode
                  first={owner.nodes.length === 0}
                  name={owner.name}
                  items={s.library}
                  add={(role) => {
                    const id = crypto.randomUUID();
                    change((d) => {
                      const p = d.flows.find((f) => f.id === owner.id)!;
                      insert(
                        p,
                        id,
                        panel.at ?? {
                          x: Math.max(-340, ...Object.values(p.positions).map((v) => v.x)) + 340,
                          y: 144,
                        },
                        role,
                      );
                      if (!panel.at) delete p.view;
                    });
                    target.close();
                    if (owner.id === flow.id && !runs.item)
                      requestAnimationFrame(() =>
                        document
                          .querySelector<HTMLElement>(`.react-flow__node[data-id="${id}"]`)
                          ?.focus({ preventScroll: true }),
                      );
                  }}
                />
              );
            }}
          </WindowContent>
        );
      })}
      {utility && (
        <Utilities
          panel={utility}
          space={s}
          records={runs.items}
          open={runs.open}
          select={select}
          close={() => showUtility(undefined)}
        />
      )}
      {prompt && <Prompt {...prompt} />}
    </Language.Provider>
  );
}
