import { config } from './space.ts';
import { compile, type Workflow } from '@agentcanvas/engine';
import type { Pipeline, Role } from './model.ts';
export type Point = { x: number; y: number };
export type Edit = (modify: (draft: Pipeline) => void) => void;
export const label = (p: Pipeline, id: string) =>
  p.nodes.find((n) => n.id === id)?.role || `未命名 ${id.slice(0, 4)}`;
export function workflow(p: Pipeline): Workflow {
  return {
    task: p.task,
    ...(p.attachments?.length ? { attachments: p.attachments } : {}),
    edges: p.edges,
    nodes: p.nodes.map(
      ({
        id,
        role,
        instructions,
        expectedOutput,
        agent,
        outputs,
        accepts,
        capabilities,
        originalInput,
      }) => ({
        originalInput: originalInput ?? false,
        agent,
        outputs,
        accepts,
        capabilities,
        id,
        role,
        instructions,
        expectedOutput,
      }),
    ),
  };
}
export function validate(p: Pipeline, structureOnly = false) {
  const g = workflow(p);
  // During wiring, missing form fields must not mask a cycle.
  if (structureOnly) {
    g.task = '_';
    g.nodes = g.nodes.map((n) => ({ ...n, role: n.role || '未命名', instructions: '_' }));
  }
  try {
    compile(g, structureOnly);
    return '';
  } catch (error) {
    const msg = (error as Error).message;
    if (msg.startsWith('contract ')) return msg.slice(9);
    if (msg.startsWith('cycle '))
      return (
        '循环依赖　' +
        msg
          .slice(6)
          .split(' -> ')
          .map((id) => label(p, id))
          .join(' → ')
      );
    if (msg.startsWith('invalid node '))
      return `请填写「${label(p, msg.slice(13))}」的角色名称和指令`;
    if (msg.startsWith('self edge')) return '不能连接自身';
    if (msg.startsWith('duplicate edge')) return '连线已存在';
    return (
      (
        {
          'empty graph': '请先添加节点',
          'empty task': '请输入全局任务',
          'disconnected graph requires confirmation': '存在独立分支，确认分别运行？',
        } as Record<string, string>
      )[msg] ?? '请检查节点和连线'
    );
  }
}
export function insert(
  p: Pipeline,
  id: string,
  point: Point,
  role: Role = { role: '新节点', instructions: '', summary: '', icon: 4 },
) {
  p.nodes.push({ ...config(role), id });
  p.positions[id] = point;
  p.selection = [id];
}
export function duplicate(p: Pipeline, ids: string[]) {
  const copies = new Map(ids.map((id) => [id, crypto.randomUUID()]));
  for (const n of [...p.nodes]) {
    const id = copies.get(n.id);
    if (id) {
      const { x, y } = p.positions[n.id]!;
      insert(p, id, { x: x + 45, y: y + 45 }, n);
    }
  }
  for (const { from, to, ...settings } of [...p.edges])
    if (copies.has(from) && copies.has(to))
      p.edges.push({ ...settings, from: copies.get(from)!, to: copies.get(to)! });
  p.selection = [...copies.values()];
}
export function remove(p: Pipeline, ids: string[]) {
  p.nodes = p.nodes.filter((n) => !ids.includes(n.id));
  p.edges = p.edges.filter((e) => !ids.includes(e.from) && !ids.includes(e.to));
  for (const id of ids) delete p.positions[id];
  p.selection = [];
}
