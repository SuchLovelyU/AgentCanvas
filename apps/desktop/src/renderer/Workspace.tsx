import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  CheckCircle,
  LayoutGrid,
  Plus,
  Trash,
  Search,
  ChevronDown,
  ChevronRight,
  Workflow,
  Pencil,
  X,
} from 'lucide-react';
import { Avatar, Toggle, Sidebar } from './ui';
import {
  find,
  save,
  config,
  dismiss,
  focus,
  type Space,
  type Tab,
  type Change,
} from '../shared/space';
import { insert, label } from '../shared/graph';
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
  const ref = useRef<HTMLDialogElement>(null);
  const [v, set] = useState(value ?? '');
  useEffect(() => {
    ref.current!.showModal();
    ref.current!.querySelector('input')?.select();
  }, []);
  return (
    <dialog ref={ref} onCancel={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (v.trim()) {
            close();
            onName?.(v.trim());
          }
        }}
      >
        <b>{text}</b>
        {onName && <input aria-label={text} value={v} onChange={(e) => set(e.target.value)} />}
        <div className="row">
          <i />
          <button type="button" onClick={close}>
            取消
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
              {name}
            </button>
          ))}
          {onName && (
            <button className="primary" disabled={!v.trim()}>
              确定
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
}: { select: (id: string) => void; records?: (p: Pipeline, query: string) => ReactNode } & Common) {
  const [query, filter] = useState<string>();
  function name(p?: Pipeline) {
    ask(p ? '重命名流水线' : '新建流水线', {}, p?.name ?? '', (name) => {
      const id = p?.id ?? crypto.randomUUID();
      change((d) => {
        if (p) d.flows.find((f) => f.id === id)!.name = name;
        else d.flows.unshift({ id, name, task: '', nodes: [], edges: [], positions: {} });
      });
      filter(undefined);
      if (!p) select(id);
    });
  }
  return (
    <Sidebar>
      <button onClick={() => name()}>
        <Plus />
        新建流水线
      </button>
      {query === undefined ? (
        <button onClick={() => filter('')}>
          <Search />
          搜索
        </button>
      ) : (
        <div className="row">
          <input
            autoFocus
            placeholder="搜索流水线和任务"
            value={query}
            onChange={(e) => filter(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') filter(undefined);
            }}
          />
          <button title="关闭搜索" onClick={() => filter(undefined)}>
            <X />
          </button>
        </div>
      )}
      <button
        onClick={() =>
          change((d) => {
            d.active = 'library';
          })
        }
      >
        <LayoutGrid />
        节点库
      </button>
      <small className="legend">流水线</small>
      {s.flows.map((p) => {
        const closed = s.collapsed.includes(p.id);
        const items = records?.(p, query ?? '');
        if (query && !p.name.includes(query) && !items) return null;
        return (
          <div key={p.id}>
            <div className={'tree row ' + (p.id === s.current && !s.active ? 'picked' : '')}>
              <button
                title={closed ? '展开' : '收起'}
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
              <button title="重命名" onClick={() => name(p)}>
                <Pencil size={14} />
              </button>
            </div>
            {(!closed || query) && items}
          </div>
        );
      })}
    </Sidebar>
  );
}
export function Tabs({
  s,
  change,
  ask,
  flow,
  children,
}: { flow: Pipeline; children?: ReactNode } & Common) {
  function close(t: Tab) {
    const drop = () => change((d) => dismiss(d, t.key));
    if (!t.draft) return drop();
    ask('保存对节点的修改？', {
      保存: () =>
        change((d) => {
          save(d, t.key);
          dismiss(d, t.key);
        }),
      放弃: drop,
    });
  }
  useEffect(() => {
    document.querySelector('.tabs .picked')?.scrollIntoView({ inline: 'nearest' });
  }, [s.active]);
  return (
    <nav className="tabs row">
      <button
        className={!s.active ? 'picked' : ''}
        onClick={() =>
          change((d) => {
            d.active = '';
          })
        }
      >
        <Workflow />
        <span className="clip">{flow.name}</span>
      </button>
      {s.tabs.map((t) => (
        <div key={t.key} className={'row ' + (s.active === t.key ? 'picked' : '')}>
          <button
            title={s.flows.find((f) => f.id === t.owner)?.name ?? '节点库'}
            onClick={() =>
              change((d) => {
                d.active = t.key;
              })
            }
          >
            <span className="clip">{(t.draft ?? find(s, t))?.role || '未命名'}</span>
            {t.draft && <span className="dirty" />}
          </button>
          <button title="关闭标签" onClick={() => close(t)}>
            <X size={13} />
          </button>
        </div>
      ))}
      {children}
    </nav>
  );
}
export function Editor({ s, t, change, ask, toggle }: { t: Tab; toggle: () => void } & Common) {
  const p = s.flows.find((f) => f.id === t.owner);
  const role = t.draft ?? find(s, t)!;
  const commit = () => change((d) => save(d, t.key));
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.ctrlKey && e.key === 's' && !document.querySelector('dialog')) {
        e.preventDefault();
        commit();
      }
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  function field(key: 'role' | 'summary' | 'instructions' | 'expectedOutput', title: string) {
    const Input = key === 'instructions' ? 'textarea' : 'input';
    return (
      <label>
        {title}
        <Input
          value={role[key] ?? ''}
          onChange={(e) => {
            const v = e.target.value;
            change((d) => {
              d.tabs.find((a) => a.key === t.key)!.draft = { ...config(role), [key]: v };
            });
          }}
        />
      </label>
    );
  }
  return (
    <>
      <div className="bar row">
        <Toggle click={toggle} />
        <small className="clip">
          {p?.name ?? '节点库'}　/　{p ? '节点编辑' : '模板编辑'}
        </small>
        <i />
        {p && (
          <button
            onClick={() =>
              ask('存入节点库', {}, role.role, (name) =>
                change((d) => {
                  d.library.unshift({ ...config(role), id: crypto.randomUUID(), role: name });
                  d.active = 'library';
                }),
              )
            }
          >
            <LayoutGrid />
            存入节点库
          </button>
        )}
        <button className="primary" onClick={commit}>
          <CheckCircle />
          {t.draft ? '保存' : '已保存'}
        </button>
      </div>
      <div className="scroll">
        <article>
          <h2 className="row">
            <Avatar icon={role.icon} />
            <span className="clip">{role.role || '未命名'}</span>
          </h2>
          <div className="pair">
            {field('role', '角色名称')}
            <label>
              智能体<div className="field">模拟 Worker</div>
            </label>
          </div>
          {field('summary', '用途摘要')}
          {field('instructions', '角色指令')}
          {field('expectedOutput', '预期输出')}
          {p && (
            <div className="pair">
              <label>
                输入来源
                <div className="field">
                  {[
                    '全局任务',
                    ...p.edges.filter((e) => e.to === t.node).map((e) => label(p, e.from)),
                  ].join(' + ')}
                </div>
              </label>
              <label>
                执行环境<div className="field">无工作目录　无文件访问</div>
              </label>
            </div>
          )}
        </article>
      </div>
    </>
  );
}
export function Library({
  s,
  flow,
  change,
  ask,
  toggle,
}: { flow: Pipeline; toggle: () => void } & Common) {
  const [q, set] = useState('');
  function add(role: Role) {
    const id = crypto.randomUUID();
    change((d) => {
      const p = d.flows.find((f) => f.id === flow.id)!;
      insert(
        p,
        id,
        { x: Math.max(-340, ...Object.values(p.positions).map((v) => v.x)) + 340, y: 144 },
        role,
      );
      delete p.view;
      d.active = '';
    });
  }
  return (
    <>
      <div className="bar row">
        <Toggle click={toggle} />
        <b>节点库</b>
        <i />
        <button
          onClick={() =>
            change((d) => {
              d.active = '';
            })
          }
        >
          返回画布
        </button>
      </div>
      <div className="scroll">
        <article>
          <input placeholder="查找模板" value={q} onChange={(e) => set(e.target.value)} />
          <p className="clip">添加到　{flow.name}</p>
          {!s.library.length && <small>在节点编辑页选择“存入节点库”</small>}
          {s.library
            .filter((n) => n.role.includes(q))
            .map((n) => (
              <div className="entry row" key={n.id}>
                <Avatar icon={n.icon} />
                <button className="clip" onClick={() => change((d) => focus(d, 'library', n.id))}>
                  {n.role}
                </button>
                <small className="clip">{n.summary}</small>
                <i />
                <button onClick={() => add(n)}>
                  <Plus />
                  添加到画布
                </button>
                <button
                  title="删除模板"
                  onClick={() =>
                    ask('删除此模板及其草稿？', {
                      删除: () =>
                        change((d) => {
                          dismiss(d, 'library:' + n.id);
                          d.library = d.library.filter((x) => x.id !== n.id);
                        }),
                    })
                  }
                >
                  <Trash />
                </button>
              </div>
            ))}
        </article>
      </div>
    </>
  );
}
