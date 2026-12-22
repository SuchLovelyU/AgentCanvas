import { useLabels } from './language';
import { RoleFields } from './Configuration';
import { outputProblem } from '@agentcanvas/engine';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  CheckCircle,
  Boxes,
  LayoutGrid,
  Plus,
  Trash,
  Search,
  ChevronDown,
  ChevronRight,
  Workflow,
  Pencil,
} from 'lucide-react';
import { Avatar, WorkerLabel } from './ui';
import { MachineMenu, type Utility } from './Utilities';
import { find, save, config, dismiss, type Space, type Tab, type Change } from '../shared/space';
import { label, validate } from '../shared/graph';
import type { Pipeline, Role } from '../shared/model';
export type Ask = (
  text: string,
  choices: Record<string, () => void>,
  value?: string,
  onName?: (name: string) => void,
) => void;
export function Prompt({
  text,
  choices,
  value,
  onName,
  close,
}: {
  text: string;
  choices: Record<string, () => void>;
  value?: string;
  onName?: (name: string) => void;
  close: () => void;
}) {
  const tr = useLabels();

  const ref = useRef<HTMLDialogElement>(null);
  const [v, set] = useState(value ?? '');
  useEffect(() => {
    ref.current!.showModal();
    ref.current!.querySelector('input')?.select();
  }, []);
  return (
    <dialog aria-label={tr(text)} ref={ref} onCancel={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (v.trim()) {
            close();
            onName?.(v.trim());
          }
        }}
      >
        <h2 className="row">
          {onName && (text === '存入节点库' ? <LayoutGrid /> : <Workflow />)}
          {tr(text)}
        </h2>
        {onName && (
          <input
            placeholder={text === '存入节点库' ? tr('模板名称') : tr('流水线名称')}
            aria-label={tr(text)}
            value={v}
            onChange={(e) => set(e.target.value)}
          />
        )}
        <div className="row">
          <i />
          <button type="button" onClick={close}>
            {tr('取消')}
          </button>
          {Object.entries(choices).map(([name, fn], i) => (
            <button
              key={name}
              className={i === 0 ? 'primary' : ''}
              type="button"
              onClick={() => {
                close();
                fn();
              }}
            >
              {tr(name)}
            </button>
          ))}
          {onName && (
            <button className="primary" disabled={!v.trim()}>
              {tr('确定')}
            </button>
          )}
        </div>
      </form>
    </dialog>
  );
}
type Common = { s: Space; change: Change; ask: Ask };
export function Navigation({
  s,
  change,
  ask,
  select,
  records,
  showUtility,
  library,
  resources,
}: {
  library: () => void;
  resources: () => void;
  select: (id: string) => void;
  records: (p: Pipeline) => ReactNode;
  showUtility: (panel: Utility) => void;
} & Common) {
  const tr = useLabels();

  function name(p?: Pipeline) {
    ask(p ? tr('重命名流水线') : tr('新建流水线'), {}, p?.name ?? '', (name) => {
      const id = p?.id ?? crypto.randomUUID();
      change((d) => {
        if (p) d.flows.find((f) => f.id === id)!.name = name;
        else d.flows.unshift({ id, name, task: '', nodes: [], edges: [], positions: {} });
      });

      if (!p) select(id);
    });
  }
  return (
    <aside>
      <button onClick={() => name()}>
        <Plus />
        {tr('新建流水线')}
      </button>
      <button onClick={() => showUtility('search')} aria-label={tr('搜索')}>
        <Search />
        {tr('搜索')}
        <i />
        <kbd>Ctrl K</kbd>
      </button>
      <button onClick={library}>
        <LayoutGrid />
        {tr('节点库')}
      </button>
      <button onClick={resources}>
        <Boxes />
        {tr('Skill 与 MCP 库')}
      </button>
      <small className="legend">{tr('流水线')}</small>
      <div className="flowList">
        {s.flows.map((p) => {
          const closed = s.collapsed.includes(p.id);

          return (
            <div key={p.id}>
              <div className={'tree row ' + (p.id === s.current && !s.active ? 'picked' : '')}>
                <button
                  title={closed ? tr('展开') : tr('收起')}
                  onClick={() =>
                    change((d) => {
                      d.collapsed = closed
                        ? d.collapsed.filter((id) => id !== p.id)
                        : [...d.collapsed, p.id];
                    })
                  }
                >
                  {closed ? <ChevronRight /> : <ChevronDown />}
                </button>
                <button className="name" onClick={() => select(p.id)} onDoubleClick={() => name(p)}>
                  <Workflow />
                  <span className="clip">{p.name}</span>
                </button>
                <button title={tr('重命名')} onClick={() => name(p)}>
                  <Pencil size={14} />
                </button>
              </div>
              {!closed && records(p)}
            </div>
          );
        })}
      </div>
      <MachineMenu show={showUtility} />
    </aside>
  );
}
export function Editor({ s, t, change, ask, target }: { t: Tab; target: Window } & Common) {
  const tr = useLabels();

  const p = s.flows.find((f) => f.id === t.owner);
  const role = t.draft ?? find(s, t)!;
  const issue =
    outputProblem(role.outputs) ||
    (p
      ? validate(
          { ...p, nodes: p.nodes.map((n) => (n.id === t.node ? { ...role, id: n.id } : n)) },
          true,
        )
      : '');
  const commit = () => {
    if (!issue) change((d) => save(d, t.key));
  };
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.ctrlKey && e.key === 's' && !target.document.querySelector('dialog')) {
        e.preventDefault();
        commit();
      }
    }
    target.addEventListener('keydown', key);
    return () => target.removeEventListener('keydown', key);
  });
  return (
    <div className="studioSplit">
      <div className="studioRail">
        <NodePreview role={role} />
        <small>{p ? tr('所属流水线') : tr('来源')}</small>
        <b>{p?.name ?? '节点库'}</b>
        {p && (
          <>
            <small>{tr('输入来源')}</small>
            <div>
              {[
                ...(role.originalInput ? [tr('原始输入')] : []),
                ...p.edges.filter((e) => e.to === t.node).map((e) => label(p, e.from)),
              ].join(' + ') || tr('无')}
            </div>
            <small>{tr('执行环境')}</small>
            <div>{tr('无工作目录　无文件访问')}</div>
          </>
        )}
      </div>
      <div className="studioContent">
        <div className="scroll">
          <article className="configArticle">
            <RoleFields
              role={role}
              update={(next) =>
                change((d) => {
                  d.tabs.find((a) => a.key === t.key)!.draft = config(next);
                })
              }
            />
          </article>
        </div>
        <div className="studioActions row">
          {issue && <small role="alert">{issue}</small>}
          <i />
          {p && (
            <button
              onClick={() =>
                !outputProblem(role.outputs) &&
                ask('存入节点库', {}, role.role, (name) =>
                  change((d) => {
                    d.library.unshift({ ...config(role), id: crypto.randomUUID(), role: name });
                  }),
                )
              }
            >
              <LayoutGrid />
              {tr('存入节点库')}
            </button>
          )}
          {t.draft && (
            <button
              onClick={() =>
                ask('放弃未保存的修改？', {
                  放弃: () =>
                    change((d) => {
                      delete d.tabs.find((a) => a.key === t.key)!.draft;
                    }),
                })
              }
            >
              {tr('放弃修改')}
            </button>
          )}
          <button disabled={!!issue} className="primary" onClick={commit}>
            <CheckCircle />
            {t.draft ? tr('保存') : tr('已保存')}
          </button>
        </div>
      </div>
    </div>
  );
}
function NodePreview({ role }: { role: Role }) {
  return (
    <div className={'nodeSurface nodeSample icon' + role.icon}>
      <div className="row nodeTitle">
        <Avatar icon={role.icon} />
        <b className="clip">{role.role.trim() || '新节点'}</b>
      </div>
      <p className="clip">{role.summary || '用途摘要'}</p>
      <div className="row foot">
        <WorkerLabel agent={role.agent} />
      </div>
    </div>
  );
}
type Templates = Space['library'];
function TemplatesList({
  items,
  select,
  remove,
}: {
  items: Templates;
  select: (item: Templates[number]) => void;
  remove?: (id: string) => void;
}) {
  const tr = useLabels();

  const [query, set] = useState('');
  const matches = items.filter((item) =>
    [item.role, item.summary].some((text) =>
      text.toLowerCase().includes(query.trim().toLowerCase()),
    ),
  );
  return (
    <>
      <div className="templateSearch row">
        <Search />
        <input placeholder={tr('查找模板')} value={query} onChange={(e) => set(e.target.value)} />
      </div>
      {!matches.length && (
        <div className="emptyLibrary">
          <LayoutGrid size={32} />
          <b>{items.length ? tr('没有匹配的模板') : tr('节点库为空')}</b>
          {!items.length && <small>{tr('在节点编辑窗口选择“存入节点库”')}</small>}
        </div>
      )}
      <div className="templateGrid">
        {matches.map((n) => (
          <div className="entry row" key={n.id}>
            <button className="templateItem" onClick={() => select(n)}>
              <Avatar icon={n.icon} />
              <span className="clip">
                <b className="clip">{n.role || '未命名'}</b>
                {n.summary && <small className="clip">{n.summary}</small>}
              </span>
              <i />
              {remove ? <Pencil /> : <Plus />}
            </button>
            {remove && (
              <button title={tr('删除模板')} onClick={() => remove(n.id)}>
                <Trash />
              </button>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
export function Library({
  items,
  change,
  ask,
  edit,
}: {
  items: Templates;
  change: Change;
  ask: Ask;
  edit: (id: string) => void;
}) {
  const tr = useLabels();

  return (
    <div className="scroll">
      <article className="catalog">
        <h2 className="row">
          {tr('全部模板')}
          <small>{items.length}</small>
        </h2>
        <TemplatesList
          items={items}
          select={(n) => edit(n.id)}
          remove={(id) =>
            ask('删除此模板及其草稿？', {
              删除: () =>
                change((d) => {
                  dismiss(d, 'library:' + id);
                  d.library = d.library.filter((n) => n.id !== id);
                }),
            })
          }
        />
      </article>
    </div>
  );
}
export function AddNode({
  first,
  items,
  name,
  add,
}: {
  items: Templates;
  name: string;
  first: boolean;
  add: (role: Role) => void;
}) {
  const tr = useLabels();

  const [custom, set] = useState(!items.length);
  const [role, update] = useState<Role>({
    originalInput: first,
    role: '',
    summary: '',
    instructions: '',
    expectedOutput: '',
    icon: 4,
  });
  return (
    <div className="studioSplit">
      <div className="studioRail">
        <div className="row destination">
          <Workflow />
          <b className="clip">{name}</b>
        </div>
        <button aria-pressed={custom} onClick={() => set(true)}>
          <Plus />
          {tr('自定义节点')}
        </button>
        <button aria-pressed={!custom} onClick={() => set(false)}>
          <LayoutGrid />
          {tr('从节点库选择')}
          <i />
          <small>{items.length}</small>
        </button>
        <i />
        {custom && <NodePreview role={role} />}
      </div>
      {custom ? (
        <form
          className="studioContent"
          onSubmit={(e) => {
            e.preventDefault();
            if (
              !e.currentTarget.querySelector('dialog') &&
              !outputProblem(role.outputs) &&
              role.role.trim()
            )
              add({ ...role, role: role.role.trim() });
          }}
        >
          <div className="scroll">
            <article className="configArticle">
              <RoleFields role={role} update={update} />
            </article>
          </div>
          <div className="studioActions row">
            <i />
            <button
              className="primary"
              disabled={!role.role.trim() || !!outputProblem(role.outputs)}
            >
              <Plus />
              {tr('添加到画布')}
            </button>
          </div>
        </form>
      ) : (
        <div className="scroll">
          <article className="catalog">
            <h2>{tr('选择模板')}</h2>
            <TemplatesList items={items} select={add} />
          </article>
        </div>
      )}
    </div>
  );
}
