const roles = {
  A: '需求分析师，界定需求和两个互斥边界。',
  B: '交互评审，基于需求给出手机状态文案及误触处理。',
  C: '技术评审，基于需求给出并发裁决和幂等策略。',
  D: '汇总验收，结合两路建议给出两条可测试的操作和预期。',
};
export type NodeId = keyof typeof roles;
export type Request = {
  node: NodeId;
  attempt: number;
  role: string;
  task: string;
  upstream: { node: NodeId; text: string }[];
};
export type Execute = (request: Request) => Promise<string>;

// Fixed M0 fixture. A generic graph engine and durable retry decisions belong in M1.
export async function review(
  task: string,
  execute: Execute,
  approveRetry: (failed: Request) => boolean = () => false,
) {
  async function run(node: NodeId, upstream: Request['upstream']) {
    const request = { node, task, role: roles[node], upstream, attempt: 1 };
    try {
      return await execute(structuredClone(request));
    } catch (error) {
      if (!approveRetry(structuredClone(request))) throw error;
      return execute({ ...request, attempt: 2 });
    }
  }
  const text = await run('A', []);
  // Drain both attempts even on failure. allSettled returns results in input order.
  const branches = ['B', 'C'] as const;
  const results = await Promise.allSettled(
    branches.map((node) => run(node, [{ node: 'A', text }])),
  );
  return run(
    'D',
    results.map((result, index) => {
      if (result.status === 'rejected') throw result.reason;
      return { node: branches[index], text: result.value };
    }),
  );
}
