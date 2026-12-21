import type { Attempt, NodeStatus, RunEvent } from '@agentcanvas/engine';
import type { RecordView } from '../shared/records';
import { label } from '../shared/graph';
export const status: Record<NodeStatus, string> = {
  running: '运行中',
  ready: '已排队',
  waiting: '等待中',
  failed: '失败',
  succeeded: '已完成',
  blocked: '受阻',
  cancelling: '取消中',
  cancelled: '已取消',
  uncertain: '待核实',
};
export function outcome(a?: Attempt) {
  return a?.result?.type === 'failed' ? a.result.code : a?.result?.text;
}
export function duration(a?: Attempt) {
  return a?.endedAt
    ? ((a.endedAt - (a.startedAt ?? a.dispatchedAt)) / 1000).toFixed(2) + ' 秒'
    : '';
}
export const title = (r: RecordView) => r.run.workflow.task.trim().split('\n')[0]!.slice(0, 32);
export const time = (t: number) => new Date(t).toLocaleTimeString('zh-CN', { hour12: false });
export function describe(r: RecordView, e: RunEvent) {
  const name = (id: string) => label(r.flow, id);
  switch (e.type) {
    case 'status':
      return status[e.status];
    case 'submitted':
      return '提交任务';
    case 'cancelRequested':
      return '申请取消';
    case 'dispatched': {
      const a = r.run.nodes
        .find((n) => n.nodeId === e.nodeId)!
        .attempts.find((a) => a.command.attemptId === e.attemptId)!;
      return (
        [...a.command.input.upstream.map((u) => name(u.nodeId)), '全局任务'].join('、') +
        ' → ' +
        name(e.nodeId)
      );
    }
    case 'report': {
      const m = e.report;
      const action =
        m.type === 'failed'
          ? `失败　${m.code}`
          : m.type === 'succeeded'
            ? '提交结果'
            : m.type === 'progress'
              ? m.text
              : m.type === 'stopped'
                ? '已停止执行'
                : '开始执行';
      return name(m.nodeId) + '　' + action;
    }
    default:
      return 'nodeId' in e
        ? name(e.nodeId) + '　' + (e.type === 'retry' ? '重试' : status[e.type])
        : '';
  }
}
