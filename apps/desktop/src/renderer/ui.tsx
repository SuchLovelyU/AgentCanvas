import { useState, useEffect, type ReactNode } from 'react';
import { FileText, Pencil, CodeXml, SquareCheck, Box, Lock, PanelLeft } from 'lucide-react';
export function Brand() {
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
      <small title={info?.version}>{info?.mode}</small>
    </header>
  );
}
export function Avatar({ icon }: { icon: number }) {
  const Icon = [FileText, Pencil, CodeXml, SquareCheck][icon] ?? Box;
  return (
    <span className={'avatar icon' + icon}>
      <Icon size={19} />
    </span>
  );
}
export function Toggle({ click }: { click: () => void }) {
  return (
    <button title="切换侧栏" onClick={click}>
      <PanelLeft />
    </button>
  );
}
export function Sidebar({ children }: { children: ReactNode }) {
  return (
    <aside>
      {children}
      <i />
      <div className="user row">
        <span>AC</span>本地工作区
        <i />
        <Lock size={15} />
      </div>
    </aside>
  );
}
