import { useLabels, useText } from './language';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Boxes,
  ArrowDownToLine,
  Check,
  FileJson,
  Layers,
  Plus,
  RefreshCw,
  Settings2,
  Trash2,
  Bot,
  Search,
  X,
  Server,
  Puzzle,
} from 'lucide-react';
import { outputProblem, type OutputField, type Interaction } from '@agentcanvas/engine';
import { agents, type Role, type Agent } from '../shared/model';
import type { Connection, Resource } from '../shared/agents';
import { AgentPicker } from './AgentPicker';
import { InteractionIcon } from './InteractionIcon';
import './configuration.css';
export const interactions = { data: '传递数据', sequence: '顺序执行', review: '提交审查' };
export const kinds = Object.keys(interactions) as Interaction[];
const directions = { data: '接收指定字段', sequence: '只等待上游完成', review: '必须接收最终结果' };
const types = { text: '文本', number: '数字', boolean: '布尔值', list: '文本列表' };
function Section({
  title,
  icon,
  children,
  action,
}: {
  title: string;
  icon: ReactNode;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="configBlock">
      <h3 className="row">
        {icon}
        {title}
        <i />
        {action}
      </h3>
      {children}
    </div>
  );
}
function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const tr = useLabels();

  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current!.showModal();
  }, []);
  return (
    <dialog className="configModal" ref={ref} aria-label={title} onCancel={close}>
      <h2 className="row">
        {title}
        <i />
        <button type="button" title={tr('关闭')} onClick={close}>
          <X />
        </button>
      </h2>
      {children}
    </dialog>
  );
}
export function Profile({ agent, close }: { agent: Connection['agent']; close: () => void }) {
  const tr = useLabels();
  const t = useText();
  const catalog = useResources();
  const [value, set] = useState<Connection & { hasKey: boolean }>();
  const [error, warn] = useState('');
  const [busy, wait] = useState(false);
  const key = useRef<HTMLInputElement>(null);
  useEffect(() => {
    window.studio.connection(agent).then(set, () => warn(tr('无法读取连接配置')));
  }, [agent]);
  return (
    <Modal title={agents[agent] + t(' 设置', ' settings')} close={close}>
      {value && (
        <>
          <div className="profileLayout">
            <div className="profileConnection">
              <div className="choiceBar row">
                {(['login', 'key'] as const).map((mode) => (
                  <button
                    type="button"
                    aria-pressed={mode === value.mode}
                    key={mode}
                    onClick={() => set({ ...value, mode })}
                  >
                    {mode === 'login'
                      ? t('使用本机登录', 'Local login')
                      : t('自定义 API Key', 'Custom API key')}
                  </button>
                ))}
              </div>
              {value.mode === 'key' ? (
                <>
                  <label>
                    {t('API 地址', 'API endpoint')}
                    <input
                      type="url"
                      value={value.url}
                      onChange={(e) => set({ ...value, url: e.target.value })}
                      placeholder="https://api.example.com/v1"
                    />
                  </label>
                  <label>
                    API Key
                    <input
                      ref={key}
                      type="password"
                      autoComplete="off"
                      placeholder={
                        value.hasKey
                          ? t(
                              '地址不变时留空保留现有密钥',
                              'Leave blank to keep the key for this endpoint',
                            )
                          : t('输入密钥', 'Enter your key')
                      }
                    />
                  </label>
                </>
              ) : (
                <p>
                  {t('使用本机客户端的登录状态。', 'Use the local client sign-in.')}
                  {value.hasKey && t('保存后将移除原密钥。', ' Saving removes your stored key.')}
                </p>
              )}
              <div className="profileFields">
                <label>
                  {t('默认模型', 'Default model')}
                  <input
                    value={value.model}
                    onChange={(e) => set({ ...value, model: e.target.value })}
                    placeholder={t('使用默认模型', 'Provider default')}
                  />
                </label>
                <label>
                  {t('思考强度', 'Reasoning effort')}
                  <select
                    value={value.effort}
                    onChange={(e) =>
                      set({ ...value, effort: e.target.value as Connection['effort'] })
                    }
                  >
                    {Object.entries({
                      default: t('跟随模型', 'Model default'),
                      low: t('低', 'Low'),
                      medium: t('中', 'Medium'),
                      high: t('高', 'High'),
                      xhigh: t('极高', 'Extra high'),
                    }).map(([id, label]) => (
                      <option key={id} value={id}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
            <div className="profileTools">
              <strong>
                {t('默认 Skill 与 MCP', 'Default Skills and MCP')} ({value.capabilities.length})
              </strong>
              <div className="row tags">
                {value.capabilities.map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() =>
                      set({ ...value, capabilities: value.capabilities.filter((x) => x !== id) })
                    }
                  >
                    {catalog.list.find((r) => r.id === id)?.name ?? t('不可用', 'Unavailable')}
                    <X size={13} />
                  </button>
                ))}
              </div>
              <Inventory
                catalog={catalog}
                selected={value.capabilities}
                toggle={(id) =>
                  set({
                    ...value,
                    capabilities: value.capabilities.includes(id)
                      ? value.capabilities.filter((x) => x !== id)
                      : [...value.capabilities, id],
                  })
                }
              />
            </div>
          </div>
          <div className="row profileFooter">
            <small>
              {t(
                '节点可单独调整默认能力。密钥由系统加密保存，模拟运行不会调用服务。',
                'Nodes can override default tools. Keys are encrypted locally. Simulations make no service calls.',
              )}
            </small>
            <i />
            <button
              type="button"
              className="primary"
              disabled={busy}
              onClick={async () => {
                wait(true);
                try {
                  const { hasKey, ...profile } = value;
                  await window.studio.configure({ ...profile, secret: key.current?.value });
                  window.dispatchEvent(new Event('agent-defaults'));
                  close();
                } catch {
                  warn(
                    tr('保存失败，请检查 HTTPS 地址、密钥和系统加密服务。更换地址需重新输入密钥。'),
                  );
                } finally {
                  wait(false);
                }
              }}
            >
              {t('保存连接', 'Save connection')}
            </button>
          </div>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </Modal>
  );
}
function useResources() {
  const [list, set] = useState<Resource[]>([]);
  const [message, notify] = useState('正在读取本机配置…');
  function refresh() {
    notify('正在读取本机配置…');
    window.studio.resources().then(
      ({ items, skipped }) => {
        set(items);
        notify(skipped.length ? '未能读取 ' + skipped.join('、') : '');
      },
      () => notify('读取失败，请刷新重试'),
    );
  }
  useEffect(refresh, []);
  return { list, message, refresh };
}
type Catalog = ReturnType<typeof useResources>;
function Inventory({
  catalog,
  selected,
  toggle,
}: {
  catalog: Catalog;
  selected?: string[];
  toggle?: (id: string) => void;
}) {
  const tr = useLabels();

  const [query, search] = useState('');
  const [kind, filter] = useState('全部');
  const { list, message, refresh } = catalog;
  const matches = list.filter(
    (r) =>
      (kind === '全部' || kind === r.kind) &&
      (r.name + ' ' + r.source).toLowerCase().includes(query.toLowerCase().trim()),
  );
  return (
    <div className="inventory">
      <div className="row">
        <div className="choiceBar row">
          {['全部', 'Skill', 'MCP'].map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => filter(k)}>
              {tr(k)} {k === '全部' ? list.length : list.filter((r) => r.kind === k).length}
            </button>
          ))}
        </div>
        <i />
        <button type="button" onClick={refresh}>
          <RefreshCw />
          {tr('刷新')}
        </button>
      </div>
      <div className="row templateSearch">
        <Search />
        <input
          value={query}
          placeholder={tr('搜索名称或来源')}
          onChange={(e) => search(e.target.value)}
        />
      </div>
      {message && <small>{message}</small>}
      <div className="inventoryList">
        {!matches.length && !message && (
          <p>{query ? tr('没有匹配的能力') : tr('未发现已安装的能力')}</p>
        )}
        {matches.map((r) => {
          const content = (
            <>
              {r.kind === 'Skill' ? <Puzzle /> : <Server />}
              <span className="clip">
                <b>{r.name}</b>
                <small>{r.source}</small>
              </span>
              <i />
              <small>{r.kind}</small>
            </>
          );
          return toggle ? (
            <button
              type="button"
              key={r.id}
              aria-pressed={selected?.includes(r.id)}
              onClick={() => toggle(r.id)}
            >
              {content}
              {selected?.includes(r.id) ? <Check /> : <Plus />}
            </button>
          ) : (
            <div key={r.id} className="row">
              {content}
            </div>
          );
        })}
      </div>
    </div>
  );
}
export function Resources() {
  const tr = useLabels();

  const catalog = useResources();
  return (
    <div className="scroll">
      <article className="catalog">
        <h2>{tr('本机能力')}</h2>
        <Inventory catalog={catalog} />
      </article>
    </div>
  );
}
export function RoleFields({ role, update }: { role: Role; update: (r: Role) => void }) {
  const tr = useLabels();

  const catalog = useResources();
  const [modal, show] = useState<'resources' | 'profile'>();
  const close = () => show(undefined);
  const agent = role.agent ?? 'mock';
  const [defaults, setDefaults] = useState<{ agent: Agent; ids: string[] }>();
  useEffect(() => {
    if (agent === 'mock') return;
    let active = true;
    function apply() {
      if (agent === 'mock') return;
      window.studio.connection(agent).then(
        (profile) => {
          if (active) setDefaults({ agent, ids: profile.capabilities });
        },
        () => {
          if (active) setDefaults(undefined);
        },
      );
    }
    apply();
    window.addEventListener('agent-defaults', apply);
    return () => {
      active = false;
      window.removeEventListener('agent-defaults', apply);
    };
  }, [agent]);
  const selected = role.capabilities ?? (defaults?.agent === agent ? defaults.ids : []);
  const accepted = role.accepts ?? kinds;
  const outputs = role.outputs ?? [];
  const change = (fields: Partial<Role>) => update({ ...role, ...fields });
  const toggle = (id: string) =>
    change({
      capabilities: selected.includes(id) ? selected.filter((k) => k !== id) : [...selected, id],
    });
  function field(
    key: 'role' | 'summary' | 'instructions' | 'expectedOutput',
    name: string,
    hint: string,
  ) {
    const Tag = key === 'instructions' ? 'textarea' : 'input';
    return (
      <label>
        {tr(name)}
        <Tag
          aria-label={tr(name)}
          value={role[key] ?? ''}
          onChange={(e) => change({ [key]: e.target.value })}
          placeholder={tr(hint)}
        />
      </label>
    );
  }
  function edit(i: number, patch: Partial<OutputField>) {
    change({ outputs: outputs.map((f, j) => (i === j ? { ...f, ...patch } : f)) });
  }
  return (
    <div className="config">
      <Section title={tr('基本信息')} icon={<Layers />}>
        <div className="basicGrid">
          {field('role', '名称', '例如，技术评审')}
          {field('summary', '描述', '一句话概括职责')}
        </div>
        {field('instructions', '提示词', '明确任务、执行步骤和约束')}
      </Section>
      <Section title={tr('执行 Agent')} icon={<Bot />} action={<small>{tr('本地模拟')}</small>}>
        <div className="row agentChoice">
          <AgentPicker
            value={agent}
            change={(agent) => change({ agent, capabilities: undefined })}
          />
          <button
            type="button"
            title={agent === 'mock' ? tr('模拟执行无需连接') : tr('Agent 设置')}
            aria-label={tr('Agent 设置')}
            disabled={agent === 'mock'}
            onClick={() => show('profile')}
          >
            <Settings2 />
          </button>
        </div>
      </Section>
      <Section
        title={tr('Skill 与 MCP')}
        icon={<Boxes />}
        action={
          <button type="button" onClick={() => show('resources')}>
            <Plus />
            {tr('选择能力')}
          </button>
        }
      >
        <div className="tags row">
          {agent !== 'mock' &&
            (role.capabilities === undefined ? (
              <small>{tr('使用 Agent 默认设置')}</small>
            ) : (
              <button type="button" onClick={() => change({ capabilities: undefined })}>
                {tr('恢复 Agent 默认设置')}
              </button>
            ))}
          {selected.length === 0 && <small>{tr('暂未选择能力')}</small>}
          {selected.map((id) => {
            const r = catalog.list.find((r) => r.id === id);
            return (
              <button type="button" key={id} title={r?.source} onClick={() => toggle(id)}>
                {r?.name ?? '不可用'}
                <X size={13} />
              </button>
            );
          })}
        </div>
      </Section>
      <Section title={tr('交互')} icon={<ArrowDownToLine />}>
        <div className="accepts">
          {(['original', ...kinds] as const).map((kind) => {
            const active =
              kind === 'original'
                ? !!role.originalInput
                : !role.originalInput && accepted.includes(kind);
            return (
              <button
                type="button"
                aria-pressed={active}
                key={kind}
                onClick={() => {
                  if (kind === 'original') change({ originalInput: !active });
                  else
                    change({
                      originalInput: false,
                      accepts: role.originalInput
                        ? [kind]
                        : active
                          ? accepted.filter((k) => k !== kind)
                          : [...accepted, kind],
                    });
                }}
              >
                <InteractionIcon kind={kind} />
                <b>{tr(kind === 'original' ? '原始输入' : interactions[kind])}</b>
                {active && <Check size={15} />}
                <small>{tr(kind === 'original' ? '用户输入的文字和附件' : directions[kind])}</small>
              </button>
            );
          })}
        </div>
      </Section>
      <Section
        title={tr('结构化输出')}
        icon={<FileJson />}
        action={
          <button
            type="button"
            onClick={() => change({ outputs: [...outputs, { name: '', type: 'text' }] })}
          >
            <Plus />
            {tr('添加字段')}
          </button>
        }
      >
        {field('expectedOutput', '最终结果', '描述交付内容与格式')}
        {outputs.map((f, i) => (
          <div key={i} className="row outputRow">
            <input
              aria-label={tr('字段名')}
              placeholder={tr('字段名')}
              value={f.name}
              onChange={(e) => edit(i, { name: e.target.value })}
            />
            <select
              aria-label={tr('字段类型')}
              value={f.type}
              onChange={(e) => edit(i, { type: e.target.value as OutputField['type'] })}
            >
              {Object.entries(types).map(([k, v]) => (
                <option key={k} value={k}>
                  {tr(v)}
                </option>
              ))}
            </select>
            <input
              aria-label={tr('字段说明')}
              placeholder={tr('说明（可选）')}
              value={f.description ?? ''}
              onChange={(e) => edit(i, { description: e.target.value })}
            />
            <button
              title={tr('删除字段')}
              type="button"
              onClick={() => change({ outputs: outputs.filter((_, j) => i !== j) })}
            >
              <Trash2 />
            </button>
          </div>
        ))}
        {outputProblem(outputs) ? (
          <small role="alert">{outputProblem(outputs)}</small>
        ) : (
          <details>
            <summary>{tr('预览输出格式')}</summary>
            <pre>
              {!outputs.length
                ? role.expectedOutput?.trim() || '最终结果（纯文本）'
                : JSON.stringify(
                    {
                      result: '最终结果',
                      ...Object.fromEntries(
                        outputs.map((f) => [
                          f.name,
                          f.type === 'boolean'
                            ? true
                            : f.type === 'number'
                              ? 0
                              : f.type === 'list'
                                ? [tr('文本')]
                                : f.description || '文本',
                        ]),
                      ),
                    },
                    null,
                    2,
                  )}
            </pre>
          </details>
        )}
      </Section>
      {modal === 'profile' && agent !== 'mock' && <Profile agent={agent} close={close} />}
      {modal === 'resources' && (
        <Modal title={tr('选择能力')} close={close}>
          <Inventory catalog={catalog} selected={selected} toggle={toggle} />
          <div className="row">
            <small>
              {tr('已选')}
              {selected.length}
            </small>
            <i />
            <button type="button" className="primary" onClick={close}>
              {tr('完成')}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
