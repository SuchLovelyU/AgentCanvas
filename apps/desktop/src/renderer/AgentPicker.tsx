import { useId, useRef } from 'react';
import { Check, ChevronsUpDown } from 'lucide-react';
import { agents, type Agent } from '../shared/model';
import { AgentIcon } from './ui';
import { useLabels } from './language';

const options = Object.keys(agents) as Agent[];
export function AgentPicker({ value, change }: { value: Agent; change: (value: Agent) => void }) {
  const tr = useLabels();
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  function focus(index: number) {
    menu.current
      ?.querySelectorAll('button')
      [(index + options.length) % options.length]?.focus({ preventScroll: true });
  }
  return (
    <>
      <button
        type="button"
        className="agentTrigger"
        ref={trigger}
        aria-haspopup="listbox"
        aria-controls={id}
        aria-label={tr('选择 Agent')}
        popoverTarget={id}
        onKeyDown={(e) => {
          if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
            e.preventDefault();
            e.currentTarget.click();
          }
        }}
      >
        <AgentIcon agent={value} />
        {tr(agents[value])}
        <i />
        <ChevronsUpDown size={16} />
      </button>
      <div
        ref={menu}
        id={id}
        className="agentOptions"
        popover="auto"
        role="listbox"
        aria-label={tr('执行 Agent')}
        onToggle={(e) => {
          if (e.newState === 'open') focus(options.indexOf(value));
        }}
        onKeyDown={(e) => {
          const index = Array.from(e.currentTarget.querySelectorAll('button')).findIndex(
            (item) => item === e.target,
          );
          const next: Record<string, number> = {
            ArrowDown: index + 1,
            ArrowUp: index - 1,
            Home: 0,
            End: options.length - 1,
          };
          if (e.key === 'Tab') {
            menu.current?.hidePopover();
            trigger.current?.focus();
            return;
          }
          if (next[e.key] !== undefined) {
            e.preventDefault();
            focus(next[e.key]!);
          }
        }}
      >
        {options.map((agent) => (
          <button
            type="button"
            role="option"
            key={agent}
            aria-selected={value === agent}
            tabIndex={-1}
            onClick={() => {
              if (agent !== value) change(agent);
              menu.current?.hidePopover();
              trigger.current?.focus({ preventScroll: true });
            }}
          >
            <AgentIcon agent={agent} />
            {tr(agents[agent])}
            <i />
            {agent === value && <Check size={16} />}
          </button>
        ))}
      </div>
    </>
  );
}
