import { useLabels } from './language';
import { useState, useRef, useEffect } from 'react';
import { Search, Settings, Info, Workflow, History, X, CornerDownLeft } from 'lucide-react';
import type { Space } from '../shared/space';
import type { RecordView } from '../shared/records';

import { time } from './events';
import './utilities.css';

export type Utility = 'search' | 'settings' | 'about';
const machine = '本地计算机';
export function MachineMenu({ show }: { show: (panel: Utility) => void }) {
  const tr = useLabels();

  const menu = useRef<HTMLDivElement>(null);
  function choose(panel: Utility) {
    menu.current?.hidePopover();
    show(panel);
  }
  return (
    <>
      <button className="machine" popoverTarget="machineMenu" aria-haspopup="menu">
        <Settings />
        {tr(machine)}
      </button>
      <div
        id="machineMenu"
        popover="auto"
        ref={menu}
        role="menu"
        aria-label={tr('计算机菜单')}
        onKeyDown={(e) => {
          if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return;
          e.preventDefault();
          const items = Array.from(e.currentTarget.querySelectorAll('button'));
          const index = items.indexOf(document.activeElement as HTMLButtonElement);
          items[(index + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
        }}
      >
        <div>{tr(machine)}</div>
        <button role="menuitem" aria-label={tr('设置')} onClick={() => choose('settings')}>
          <Settings />
          {tr('设置')}
          <i />
          <kbd>Ctrl ,</kbd>
        </button>
        <button role="menuitem" onClick={() => choose('about')}>
          <Info />
          {tr('关于')}
        </button>
      </div>
    </>
  );
}
type Props = {
  panel: Exclude<Utility, 'settings'>;
  space: Space;
  records: RecordView[];
  open: (owner: string, id: string) => void;
  select: (id: string) => void;

  close: () => void;
};
export function Utilities(props: Props) {
  const tr = useLabels();

  const dialog = useRef<HTMLDialogElement>(null);
  const { panel, close } = props;
  const title = { search: '搜索', settings: '设置', about: '关于' }[panel];
  useEffect(() => {
    dialog.current!.showModal();
    dialog.current!.querySelector<HTMLInputElement>('input[type=search]')?.focus();
  }, []);
  return (
    <dialog
      ref={dialog}
      className={'utility ' + panel}
      aria-label={tr(title)}
      onCancel={close}
      onClick={(e) => {
        if (e.target !== dialog.current) return;
        const r = e.currentTarget.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
          close();
      }}
    >
      {panel === 'search' ? (
        <SearchBox {...props} />
      ) : (
        <>
          <h2 className="row">
            <Info />
            {tr(title)}
            <i />
            <button title={tr('关闭')} onClick={close}>
              <X />
            </button>
          </h2>
          <About />
        </>
      )}
    </dialog>
  );
}
function About() {
  const tr = useLabels();

  const [info, set] = useState<Awaited<ReturnType<Window['studio']['info']>>>();
  useEffect(() => {
    void window.studio.info().then(set);
  }, []);
  return (
    <>
      <div className="row">
        AgentCanvas
        <i />
        <small>{info?.version}</small>
      </div>
      <div className="row">
        {tr(machine)}
        <i />
        <small>{tr(info?.mode ?? '')}</small>
      </div>
    </>
  );
}
function SearchBox({ space, records, open, select, close }: Props) {
  const tr = useLabels();

  const [query, set] = useState('');
  const [index, focus] = useState(0);
  const key = query.trim().toLowerCase();
  const names = new Map(space.flows.map((p) => [p.id, p.name]));
  const flows = key ? space.flows.filter((p) => p.name.toLowerCase().includes(key)) : [];
  const matches = key
    ? records.filter(
        (r) =>
          names.has(r.flow.id) &&
          (r.run.workflow.task.toLowerCase().includes(key) ||
            names.get(r.flow.id)!.toLowerCase().includes(key)),
      )
    : [];
  const count = flows.length + matches.length;
  const active = Math.min(index, count - 1);
  function choose(i: number) {
    const flow = flows[i];
    const record = matches[i - flows.length];
    if (flow) select(flow.id);
    else if (record) open(record.flow.id, record.id);
    else return;
    close();
  }
  function result(i: number, id: string, text: string, meta?: string) {
    return (
      <div
        key={id}
        role="option"
        aria-selected={i === active}
        id={'hit-' + i}
        className="row hit"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => choose(i)}
      >
        {meta ? <History /> : <Workflow />}
        <span className="clip" title={text}>
          {text}
        </span>
        <i />
        {meta && <small className="clip">{meta}</small>}
        {i === active && <CornerDownLeft size={14} />}
      </div>
    );
  }
  return (
    <>
      <div className="row query">
        <Search size={20} />
        <input
          type="search"
          aria-label={tr('搜索流水线和工作记录')}
          role="combobox"
          aria-expanded={!!key}
          aria-controls="hits"
          aria-activedescendant={active >= 0 ? 'hit-' + active : undefined}
          placeholder={tr('搜索流水线和工作记录')}
          value={query}
          onChange={(e) => {
            set(e.target.value);
            focus(0);
            document.getElementById('hits')?.scrollTo(0, 0);
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === 'Escape') {
              e.preventDefault();
              close();
              return;
            }
            if (e.key === 'Enter') choose(active);
            if (count && ['ArrowUp', 'ArrowDown'].includes(e.key)) {
              e.preventDefault();
              const next = (active + (e.key === 'ArrowUp' ? -1 : 1) + count) % count;
              focus(next);
              document.getElementById('hit-' + next)?.scrollIntoView({ block: 'nearest' });
            }
          }}
        />
        <button aria-label={tr('关闭搜索')} onClick={close}>
          <kbd>Esc</kbd>
        </button>
      </div>
      <div id="hits" role="listbox" hidden={!key}>
        {flows.length > 0 && <small>{tr('流水线')}</small>}
        {flows.map((p, i) => result(i, p.id, p.name))}
        {matches.length > 0 && <small>{tr('工作记录')}</small>}
        {matches.map((r, i) =>
          result(
            i + flows.length,
            r.id,
            r.run.workflow.task,
            `${names.get(r.flow.id)}　${time(r.run.createdAt)}`,
          ),
        )}
        {!count && <div className="noHits">{tr('没有匹配的流水线或工作记录')}</div>}
      </div>
    </>
  );
}
