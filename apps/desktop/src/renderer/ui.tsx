import { Caption } from './Caption';
import { useLabels } from './language';
import { agents, type Agent } from '../shared/model';
import codex from './assets/agents/codex.svg';
import claudecode from './assets/agents/claudecode.svg';
import geminicli from './assets/agents/geminicli.svg';
import opencode from './assets/agents/opencode.svg';
import { useState, useEffect } from 'react';
import { PanelLeft, Terminal } from 'lucide-react';
export function Brand() {
  const tr = useLabels();

  const [info, set] = useState<Awaited<ReturnType<Window['studio']['info']>>>();
  useEffect(() => {
    void window.studio.info().then(set);
  }, []);
  return (
    <header>
      <svg width="24" height="24" viewBox="0 0 24 24">
        <path
          d="M2 19 11 3Q12 1 13 3L21 18M6 13H17"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <circle cx="21" cy="18" r="3.1" fill="#59657b" />
      </svg>
      <strong>AgentCanvas</strong>
      <i />
      <small title={info?.version}>{tr(info?.mode ?? '')}</small>
      <Caption />
    </header>
  );
}
// Shared 24-unit grid, open contours and rounded terminals for small node headers.
const roleMarks = [
  // Brief and magnifier
  <>
    <path d="M10 21H7.5C4.5 21 3 19.5 3 16.5v-9C3 4.5 4.5 3 7.5 3h7C17.5 3 19 4.5 19 7.5V9M7.5 8h7M7.5 12h2" />
    <circle cx="15.7" cy="15.7" r="4.2" />
    <path d="m18.8 18.8 2.8 2.8" />
  </>,
  // Open frame and pen
  <path d="M11 3.5H8c-3 0-4.5 1.5-4.5 4.5v8c0 3 1.5 4.5 4.5 4.5h8c3 0 4.5-1.5 4.5-4.5v-3M9 15l.9-3.6 8.2-8.2a2.2 2.2 0 0 1 3.1 3.1L13 14.5 9 15Z" />,
  // Interlocking code brackets
  <path d="M9 4.4 3.3 10a2.8 2.8 0 0 0 0 4L9 19.6M15 4.4l5.7 5.6a2.8 2.8 0 0 1 0 4L15 19.6M13.5 8l-3 8" />,
  // Verification seal
  <path d="M9.6 3a3.6 3.6 0 0 1 4.8 0q.8.7 2 .8a4 4 0 0 1 3.8 3.8q.1 1.2.8 2a3.6 3.6 0 0 1 0 4.8q-.7.8-.8 2a4 4 0 0 1-3.8 3.8q-1.2.1-2 .8a3.6 3.6 0 0 1-4.8 0q-.8-.7-2-.8a4 4 0 0 1-3.8-3.8q-.1-1.2-.8-2a3.6 3.6 0 0 1 0-4.8q.7-.8.8-2a4 4 0 0 1 3.8-3.8q1.2-.1 2-.8ZM8.2 12.1l2.6 2.6 5.2-5.3" />,
];
const customMark = (
  <>
    <rect x="3" y="3" width="7" height="7" rx="2.8" />
    <circle cx="17.5" cy="6.5" r="3.5" />
    <circle cx="6.5" cy="17.5" r="3.5" />
    <path d="M14 17.5h7m-3.5-3.5v7" />
  </>
);
export function Avatar({ icon }: { icon: number }) {
  return (
    <span className="avatar" aria-hidden="true">
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {roleMarks[icon] ?? customMark}
      </svg>
    </span>
  );
}
const logos = { codex, claudecode, geminicli, opencode };
export function AgentIcon({ agent }: { agent: Agent }) {
  return agent === 'mock' ? (
    <Terminal size={16} />
  ) : (
    <span
      aria-hidden="true"
      className="agentLogo"
      style={{ maskImage: `url("${logos[agent]}")` }}
    />
  );
}
export function WorkerLabel({ agent = 'mock' }: { agent?: Agent }) {
  const tr = useLabels();

  return (
    <span className="workerLabel">
      <AgentIcon agent={agent} />
      {tr(agents[agent] ?? '')}
    </span>
  );
}
export function Toggle({ click }: { click: () => void }) {
  const tr = useLabels();

  return (
    <button title={tr('切换侧栏')} onClick={click}>
      <PanelLeft />
    </button>
  );
}
