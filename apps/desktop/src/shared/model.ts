import type { Step, Workflow } from '@agentcanvas/engine';
export const agents = {
  mock: '模拟 Worker',
  codex: 'Codex',
  claudecode: 'Claude Code',
  geminicli: 'Gemini CLI',
  opencode: 'OpenCode',
};
export type Agent = keyof typeof agents;
export type Role = Omit<Step, 'id' | 'agent'> & { summary: string; icon: number; agent?: Agent };
export type Pipeline = {
  selection?: string[];
  view?: { x: number; y: number; zoom: number };
  id: string;
  name: string;
  task: string;
  attachments?: Workflow['attachments'];
  nodes: (Role & { id: string })[];
  edges: Workflow['edges'];
  positions: Record<string, { x: number; y: number }>;
};
export function example(): Pipeline {
  return {
    id: 'review',
    name: '需求评审',
    task: '评审手机端远程取消任务的交互与技术方案',
    nodes: [
      {
        id: 'A',
        originalInput: true,
        icon: 0,
        role: '需求分析师',
        summary: '提取需求与边界条件',
        instructions: '拆解全局任务，明确目标用户、触发条件与边界场景。',
        expectedOutput: '需求清单与待确认问题',
      },
      {
        id: 'B',
        icon: 1,
        role: '交互评审',
        summary: '检查操作路径与异常反馈',
        instructions: '按照需求分析逐步检查操作、反馈、异常和恢复路径。',
        expectedOutput: '交互风险和修订建议',
      },
      {
        id: 'C',
        icon: 2,
        role: '技术评审',
        summary: '识别实现风险与依赖',
        instructions:
          '你是一名负责可靠性的工程师。检查需求中的状态变化、数据依赖与并发冲突。\n\n按优先级列出风险。每项风险附上触发条件、用户影响和可复现的验证方法。',
        expectedOutput: '技术风险与验证方法',
      },
      {
        id: 'D',
        icon: 3,
        role: '汇总验收',
        summary: '生成可验证的验收清单',
        instructions: '对照两份评审意见标出分歧，合并为可以测试的验收条件。',
        expectedOutput: '验收清单与争议项',
      },
    ],
    edges: [
      { from: 'A', to: 'B' },
      { from: 'A', to: 'C' },
      { from: 'B', to: 'D' },
      { from: 'C', to: 'D' },
    ],
    positions: {
      A: { x: 0, y: 144 },
      B: { x: 404, y: 0 },
      C: { x: 404, y: 288 },
      D: { x: 808, y: 144 },
    },
  };
}
