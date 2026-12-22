import { useLabels } from './language';
import { useState, useEffect } from 'react';
import { Play, Pause, StepBack, StepForward, X } from 'lucide-react';
import type { RecordView } from '../shared/records';
import type { NodeRun } from '@agentcanvas/engine';
// Only project committed events. A result without a stopped report remains provisional.
export function atCursor(item: RecordView, cursor: number): RecordView {
  const events = item.events.slice(0, cursor);
  const nodes = item.run.nodes.map(
    ({ nodeId }): NodeRun => ({ nodeId, status: 'waiting', attempts: [] }),
  );
  const byId = new Map(nodes.map((n) => [n.nodeId, n]));
  const attempts = new Map(
    item.run.nodes.flatMap((n) => n.attempts.map((a) => [a.command.attemptId, a] as const)),
  );
  for (const e of events) {
    if (e.type === 'report' && e.report.type === 'stopped') {
      const a = attempts.get(e.report.attemptId)!;
      const n = byId.get(e.report.nodeId)!;
      n.attempts[n.attempts.length - 1] = a;
      n.status = a.status;
    } else if (e.type === 'dispatched') {
      const n = byId.get(e.nodeId)!;
      const { command, dispatchedAt } = attempts.get(e.attemptId)!;
      n.attempts.push({ command, dispatchedAt, seq: 0, status: 'running' });
      n.status = 'running';
    } else if (
      e.type === 'ready' ||
      e.type === 'blocked' ||
      e.type === 'waiting' ||
      e.type === 'retry'
    )
      byId.get(e.nodeId)!.status = e.type === 'retry' ? 'waiting' : e.type;
  }
  return { ...item, events, run: { ...item.run, nodes, cursor } };
}
export function Timeline({
  cursor,
  seek,
  max,
  exit,
}: {
  cursor: number;
  seek: (step: number) => void;
  max: number;
  exit: () => void;
}) {
  const tr = useLabels();

  const [playing, play] = useState(false);
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') exit();
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [exit]);
  useEffect(() => {
    if (!playing) return;
    if (cursor === max) {
      play(false);
      return;
    }
    const timer = setTimeout(() => seek(cursor + 1), 420);
    return () => clearTimeout(timer);
  }, [playing, cursor, max, seek]);
  const step = (n: number) => {
    play(false);
    seek(n);
  };
  return (
    <div className="timeline glass row">
      <button title={tr('上一步')} disabled={!cursor} onClick={() => step(cursor - 1)}>
        <StepBack />
      </button>
      <button
        title={playing ? tr('暂停') : tr('播放')}
        onClick={() => {
          if (cursor === max) seek(0);
          play(!playing);
        }}
      >
        {playing ? <Pause /> : <Play />}
      </button>
      <button title={tr('下一步')} disabled={cursor === max} onClick={() => step(cursor + 1)}>
        <StepForward />
      </button>
      <input
        type="range"
        aria-label={tr('回放进度')}
        min={0}
        max={max}
        value={cursor}
        onChange={(e) => step(+e.target.value)}
      />
      <small>
        {cursor} / {max}
      </small>
      <button title={tr('退出回放')} onClick={exit}>
        <X />
      </button>
    </div>
  );
}
