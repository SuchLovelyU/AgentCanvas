import { useEffect, useState, useRef } from 'react';
import {
  Settings,
  Search,
  ArrowLeft,
  Bot,
  RefreshCw,
  Download,
  ArrowUpCircle,
  Languages,
  PanelLeft,
  ChevronDown,
  ExternalLink,
} from 'lucide-react';
import type { Change, Space } from '../shared/space';
import type { Provider, LocalAgent, Installation } from '../shared/agents';
import { agents } from '../shared/model';
import { limits, minimum } from './ResizableSidebar';
import { AgentIcon } from './ui';
import { Profile } from './Configuration';
import { useText } from './language';
import './preferences.css';
export function Preferences({
  space,
  change,
  target,
}: {
  space: Space;
  change: Change;
  target: Window;
}) {
  const t = useText();
  const [agentPage, select] = useState(false);
  const [query, search] = useState('');
  const q = query.trim().toLowerCase();
  const general = t('常规', 'General'),
    agentsTitle = t('Agent 配置', 'Agents');
  const generalMatch = '常规 应用语言 侧栏宽度 general language sidebar'.includes(q);
  const agentMatch =
    'agent 配置 安装 升级 模型 思考强度 skill mcp api key url model install update'.includes(q);
  const matching = Object.entries(agents).some(
    ([key, x]) => key !== 'mock' && x.toLowerCase().includes(q),
  );
  const showAgents = (agentMatch || matching) && (!generalMatch || agentPage);
  const { maximum, standard } = limits();
  const width = Math.min(maximum, space.sidebarWidth ?? standard);
  const resize = (n?: number) =>
    change((d) => {
      d.sidebarWidth = n;
    });
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape' && !target.document.querySelector('dialog[open]')) {
        if (query) search('');
        else target.close();
      }
    }
    target.addEventListener('keydown', key);
    return () => target.removeEventListener('keydown', key);
  }, [target, query]);
  return (
    <div className="prefs">
      <nav>
        <button onClick={() => target.close()}>
          <ArrowLeft />
          {t('返回应用', 'Back to app')}
        </button>
        <label className="prefSearch">
          <Search />
          <input
            type="search"
            placeholder={t('搜索设置', 'Search settings')}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <small>{t('应用', 'Application')}</small>
        {generalMatch && (
          <button
            aria-pressed={!showAgents}
            onClick={() => {
              select(false);
              search('');
            }}
          >
            <Settings />
            {general}
          </button>
        )}
        {(agentMatch || matching) && (
          <button
            aria-pressed={showAgents}
            onClick={() => {
              select(true);
              search('');
            }}
          >
            <Bot />
            {agentsTitle}
          </button>
        )}
      </nav>
      <div className="prefContent">
        <div className="prefInner">
          {showAgents ? (
            <AgentList filter={agentMatch ? '' : q} />
          ) : generalMatch ? (
            <>
              <h1>{general}</h1>
              <p>{t('设置应用语言和其他偏好', 'Set the app language and other preferences.')}</p>
              <h3>{t('语言和布局', 'Language and layout')}</h3>
              <div className="prefRow">
                <Languages />
                <div>
                  <strong>{t('应用语言', 'App language')}</strong>
                  <p>
                    {t('选择菜单和控件的显示语言', 'Choose the language for menus and controls.')}
                  </p>
                </div>
                <select
                  aria-label={t('应用语言', 'App language')}
                  value={space.language ?? 'zh-CN'}
                  onChange={(e) => {
                    const lang = e.target.value as Space['language'];
                    change((d) => {
                      d.language = lang;
                    });
                  }}
                >
                  <option value="system">{t('跟随系统', 'System')}</option>
                  <option value="zh-CN">简体中文</option>
                  <option value="en">English</option>
                </select>
              </div>
              <div className="prefRow">
                <PanelLeft />
                <div>
                  <strong>{t('侧栏宽度', 'Sidebar width')}</strong>
                  <p>{width} px</p>
                </div>
                <input
                  aria-label={t('侧栏宽度', 'Sidebar width')}
                  type="range"
                  min={minimum}
                  max={maximum}
                  value={width}
                  onChange={(e) => resize(e.target.valueAsNumber)}
                />
                <button disabled={space.sidebarWidth === undefined} onClick={() => resize()}>
                  {t('恢复默认', 'Reset')}
                </button>
              </div>
            </>
          ) : (
            <p>{t('没有匹配的设置', 'No matching settings')}</p>
          )}
        </div>
      </div>
    </div>
  );
}
function AgentList({ filter }: { filter: string }) {
  const t = useText();
  const [items, set] = useState<LocalAgent[]>([]);
  const [profile, edit] = useState<Provider>();
  const [busy, wait] = useState<Provider>();
  const [loading, load] = useState(true);
  const [note, notify] = useState('');
  const [checking, check] = useState(false);
  const token = useRef(0);
  async function refresh() {
    const id = ++token.current;
    load(true);
    check(true);
    try {
      const local = await window.studio.inventory();
      if (token.current !== id) return;
      set(local);
      load(false);
      const versions = await window.studio.versions();
      if (token.current !== id) return;
      set(local.map((a) => ({ ...a, latest: versions.find((v) => v.agent === a.agent)?.version })));
      if (versions.some((v) => !v.version))
        notify(
          t(
            '部分版本信息暂时不可用，可稍后刷新。',
            'Some release versions are unavailable. Refresh to retry.',
          ),
        );
    } catch {
      notify(t('检测失败，请刷新重试', 'Detection failed. Try refreshing.'));
    } finally {
      if (token.current === id) {
        load(false);
        check(false);
      }
    }
  }
  useEffect(() => {
    void refresh();
    return () => {
      token.current++;
    };
  }, []);
  async function manage(agent: Provider, item?: Installation) {
    wait(agent);
    notify('');
    try {
      const result = await window.studio.manage(agent, item?.path, t('zh', 'en') === 'en');
      if (result === 'done') await refresh();
      notify(
        {
          done: t(
            '已执行安装命令，已重新检测本机。',
            'Installation command completed. Local tools rescanned.',
          ),
          cancelled: '',
          npm: t('找不到 npm，请先安装 Node.js 和 npm。', 'Install Node.js and npm first.'),
          external: t(
            '请通过原安装工具升级此副本。',
            'Update this copy using its original installer.',
          ),
          store: t(
            '在 Microsoft Store 中更新后，请刷新列表。',
            'Refresh after updating in Microsoft Store.',
          ),
        }[result],
      );
    } catch {
      notify(
        t(
          '操作失败，请检查网络、安装权限和安装路径后刷新。',
          'Check your network, install permissions and paths, then refresh.',
        ),
      );
    } finally {
      wait(undefined);
    }
  }
  return (
    <>
      <div className="row">
        <h1>{t('Agent 配置', 'Agents')}</h1>
        <i />
        <button
          className="refreshAgents"
          disabled={checking || !!busy}
          onClick={() => {
            notify('');
            void refresh();
          }}
        >
          <RefreshCw />
          {t('重新检测', 'Refresh')}
        </button>
      </div>
      <p>
        {t(
          '管理本机命令行工具和各 Agent 的默认设置',
          'Manage local command-line tools and agent defaults.',
        )}
      </p>
      {loading && <p role="status">{t('正在检测本机安装…', 'Checking local installations…')}</p>}
      {[true, false].map((installed) => {
        const rows = items.filter(
          (a) => !!a.copies.length === installed && agents[a.agent].toLowerCase().includes(filter),
        );
        return rows.length ? (
          <div key={String(installed)}>
            <h3>
              {installed ? t('已安装', 'Installed') : t('未安装', 'Not installed')}{' '}
              <small>{rows.length}</small>
            </h3>
            {rows.map(({ agent, copies, latest }) => {
              const action = (item?: Installation) => {
                const store = item?.source === 'Store';
                const current =
                  item?.source === 'npm' &&
                  latest &&
                  item.version &&
                  latest.localeCompare(item.version, 'en', { numeric: true }) <= 0;
                return (
                  <>
                    <div className="version">
                      {item?.version ?? item?.source ?? ''}
                      {item?.source === 'npm' && latest && !current && (
                        <p>
                          {t('可升级至 ', 'Available ')}
                          {latest}
                        </p>
                      )}
                    </div>
                    {item?.source === 'PATH' ? (
                      <small
                        className="upToDate"
                        title={t('请通过原安装工具升级此副本。', 'Use the original installer.')}
                      >
                        {t('手动升级', 'Manual update')}
                      </small>
                    ) : current ? (
                      <small className="upToDate">{t('已是最新', 'Up to date')}</small>
                    ) : (
                      <button
                        className="installAction"
                        disabled={!!busy}
                        onClick={() => manage(agent, item)}
                      >
                        {store ? <ExternalLink /> : item ? <ArrowUpCircle /> : <Download />}
                        {busy === agent
                          ? t('处理中', 'Working')
                          : store
                            ? t('商店更新', 'Store')
                            : item
                              ? t('升级', 'Update')
                              : t('安装', 'Install')}
                      </button>
                    )}
                  </>
                );
              };
              return (
                <div className="prefAgent" key={agent}>
                  <div className="prefRow">
                    <AgentIcon agent={agent} />
                    <div>
                      <strong>{agents[agent]}</strong>
                      <p className="clip" title={copies[0]?.path}>
                        {copies[0]
                          ? copies[0].source + '　' + copies[0].path
                          : t('通过 npm 安装', 'Install via npm')}
                      </p>
                    </div>
                    {action(copies[0])}
                    <button
                      className="agentGear"
                      title={agents[agent] + t(' 设置', ' settings')}
                      onClick={() => edit(agent)}
                    >
                      <Settings />
                    </button>
                  </div>
                  {copies.length > 1 && (
                    <details>
                      <summary>
                        <ChevronDown size={14} />
                        {t('其他安装位置', 'Other installations')} ({copies.length - 1})
                      </summary>
                      {copies.slice(1).map((item) => (
                        <div className="prefRow" key={item.path}>
                          <div>
                            <strong>{item.source}</strong>
                            <p title={item.path} className="clip">
                              {item.path}
                            </p>
                          </div>
                          {action(item)}
                        </div>
                      ))}
                    </details>
                  )}
                </div>
              );
            })}
          </div>
        ) : null;
      })}
      <p role="status">{note}</p>
      {profile && <Profile agent={profile} close={() => edit(undefined)} />}
    </>
  );
}
