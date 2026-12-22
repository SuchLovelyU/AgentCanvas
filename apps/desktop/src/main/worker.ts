import type { Execute, Report, Signal } from '@agentcanvas/engine';
// Commands arrive in process. Only the worker simulates elapsed work.
export class MockWorker {
  private jobs = new Map<string, () => void>();
  execute(c: Execute, fail: boolean, report: (r: Report) => void) {
    const { attemptId, nodeId, runId, workerId, input } = c;
    let seq = 0;
    const send = (signal: Signal) =>
      report({
        ...signal,
        runId,
        nodeId,
        workerId,
        attemptId,
        seq: ++seq,
        eventId: `${attemptId}:${seq}`,
      });
    const stop = () => {
      this.jobs.delete(attemptId);
      send({ type: 'stopped' });
    };
    const timer = setTimeout(
      () => {
        if (fail) send({ type: 'failed', code: 'MOCK_FIRST_ATTEMPT_FAILED' });
        else {
          const sources = input.upstream
            .map((u) => (u.kind === 'review' ? '审查：' : '') + u.text.split('\n')[0])
            .join('、');
          const text = [
            `${input.role}（模拟输出）`,
            input.expectedOutput ? `交付要求：${input.expectedOutput}` : '',
            sources ? `已收到：${sources}` : '',
            input.task ? `任务：${input.task}` : '',
          ]
            .filter(Boolean)
            .join('\n');
          const fields = input.outputs?.map(({ name, type }) => [
            name,
            type === 'number'
              ? input.upstream.length
              : type === 'boolean'
                ? true
                : type === 'list'
                  ? [input.role]
                  : `${input.role}的${name}（模拟）`,
          ]);
          send({
            type: 'succeeded',
            text: fields?.length
              ? JSON.stringify({ result: text, ...Object.fromEntries(fields) }, null, 2)
              : text,
          });
        }
        stop();
      },
      nodeId === 'B' ? 1750 : 1150,
    );
    this.jobs.set(attemptId, () => {
      clearTimeout(timer);
      setImmediate(stop);
    });
    send({ type: 'started' });
  }
  cancel(id: string) {
    this.jobs.get(id)?.();
  }
}
