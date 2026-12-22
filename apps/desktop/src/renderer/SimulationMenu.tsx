import { useLabels } from './language';
import { useRef } from 'react';
import { Check, ChevronDown, CirclePlay, SlidersHorizontal } from 'lucide-react';
import type { Pipeline } from '../shared/model';
import { Avatar } from './ui';

export function SimulationMenu({
  nodes,
  value,
  choose,
}: {
  nodes: Pipeline['nodes'];
  value: string;
  choose: (id: string) => void;
}) {
  const tr = useLabels();

  const menu = useRef<HTMLDivElement>(null);
  const active = nodes.find((n) => n.id === value);
  function option(node?: Pipeline['nodes'][number]) {
    const id = node?.id ?? '';
    const name = node ? node.role || '未命名' : tr('正常执行');
    const checked = id === (active?.id ?? '');
    return (
      <button
        key={id}
        role="menuitemradio"
        aria-checked={checked}
        aria-label={node ? name + '首次失败' : name}
        title={name}
        tabIndex={-1}
        onClick={() => {
          choose(id);
          menu.current?.hidePopover();
        }}
      >
        {node ? (
          <Avatar icon={node.icon} />
        ) : (
          <span className="avatar">
            <CirclePlay />
          </span>
        )}
        <span className="clip">{name}</span>
        <i />
        {checked && <Check size={16} />}
      </button>
    );
  }
  return (
    <>
      <button
        className="scenarioTrigger"
        aria-label={tr('模拟场景')}
        aria-haspopup="menu"
        popoverTarget="scenarioMenu"
      >
        <SlidersHorizontal size={14} />
        <span className="clip">{active ? active.role || '未命名' : tr('正常执行')}</span>
        {active && '首次失败'}
        <ChevronDown size={14} />
      </button>
      <div
        id="scenarioMenu"
        ref={menu}
        role="menu"
        aria-label={tr('选择模拟场景')}
        popover="auto"
        onToggle={(e) => {
          if (e.newState === 'open')
            e.currentTarget.querySelector<HTMLElement>('[aria-checked=true]')?.focus();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Tab') {
            e.currentTarget.hidePopover();
            return;
          }
          const items = Array.from(e.currentTarget.querySelectorAll('button'));
          const index = items.indexOf(document.activeElement as HTMLButtonElement);
          const next: Record<string, number> = {
            ArrowDown: index + 1,
            ArrowUp: index - 1,
            Home: 0,
            End: items.length - 1,
          };
          const target = next[e.key];
          if (target === undefined) return;
          e.preventDefault();
          items[(target + items.length) % items.length]?.focus();
        }}
      >
        {option()}
        {nodes.length > 0 && <div className="scenarioLabel">{tr('模拟首次失败')}</div>}
        {nodes.map(option)}
      </div>
    </>
  );
}
