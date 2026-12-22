export type Interaction = 'sequence' | 'data' | 'review';
export type OutputField = {
  name: string;
  type: 'text' | 'number' | 'boolean' | 'list';
  description?: string;
};
export type Link = { from: string; to: string; kind?: Interaction; fields?: string[] };
export type Step = {
  id: string;
  role: string;
  instructions: string;
  expectedOutput?: string;
  originalInput?: boolean;
  accepts?: Interaction[];
  outputs?: OutputField[];
  capabilities?: string[];
  agent?: string;
};
export type Workflow = {
  task: string;
  attachments?: { id: string; name: string; size: number; type: string }[];
  nodes: Step[];
  edges: Link[];
};
export function outputProblem(fields: OutputField[] = []) {
  const names = new Set(['result', '__proto__', 'prototype', 'constructor']);
  for (const f of fields) {
    if (!['text', 'number', 'boolean', 'list'].includes(f.type)) return '未知的输出字段类型';
    if (!/^[\p{L}_][\p{L}\p{N}_-]{0,47}$/u.test(f.name))
      return '字段名需以文字或下划线开头，最多 48 个字符';
    if (names.has(f.name)) return '字段名重复或被保留：' + f.name;
    names.add(f.name);
  }
  return '';
}
export function linkProblem(source: Step, target: Step, link: Link) {
  if (target.originalInput) return `请先断开「${target.role}」的入线，再选择原始输入`;
  const kind = link.kind ?? 'data';
  if (!['sequence', 'data', 'review'].includes(kind)) return '未知的交互类型';
  if (target.accepts && !target.accepts.includes(kind)) return `「${target.role}」未接受此交互`;
  const fields = link.fields ?? (kind === 'sequence' ? [] : ['result']);
  if (kind === 'sequence' && fields.length) return '顺序连接不传递输出';
  if (kind === 'review' && !fields.includes('result')) return '审查必须传递最终结果';
  if (kind === 'data' && !fields.length) return '至少选择一个传递字段';
  if (new Set(fields).size !== fields.length) return '传递字段重复';
  const missing = fields.find((k) => k !== 'result' && !source.outputs?.some((f) => f.name === k));
  return missing !== undefined ? `「${source.role}」缺少输出字段 ${missing}` : '';
}
export type Plan = { order: string[]; parents: Map<string, string[]>; steps: Map<string, Step> };
const present = (text: string) => typeof text === 'string' && !!text.trim();

export function compile(graph: Workflow, confirmDisconnected = false): Plan {
  if (!present(graph.task)) throw new Error('empty task');
  if (!graph.nodes.length) throw new Error('empty graph');
  const steps = new Map<string, Step>();
  const parents = new Map<string, string[]>();
  const children = new Map<string, Set<string>>();
  for (const step of graph.nodes) {
    const { id, role, instructions } = step;
    if (!present(id) || !present(role) || !present(instructions))
      throw new Error(`invalid node ${id}`);
    if (steps.has(id)) throw new Error(`duplicate node ${id}`);
    const problem = outputProblem(step.outputs);
    if (problem) throw new Error('contract ' + problem);
    steps.set(id, step);
    parents.set(id, []);
    children.set(id, new Set());
  }
  for (const link of graph.edges) {
    const { from, to } = link;
    if (!steps.has(from) || !steps.has(to)) throw new Error(`missing endpoint ${from} -> ${to}`);
    if (from === to) throw new Error(`self edge ${from}`);
    if (children.get(from)!.has(to)) throw new Error(`duplicate edge ${from} -> ${to}`);
    const issue = linkProblem(steps.get(from)!, steps.get(to)!, link);
    if (issue) throw new Error('contract ' + issue);
    children.get(from)!.add(to);
    parents.get(to)!.push(from);
  }
  // Kahn's algorithm. Keep parents intact for constructing ordered inputs.
  const remaining = new Map([...parents].map(([id, list]) => [id, list.length]));
  const order = [...steps.keys()].filter((id) => remaining.get(id) === 0).sort();
  for (const id of order) {
    for (const child of children.get(id)!) {
      const count = remaining.get(child)! - 1;
      remaining.set(child, count);
      if (!count) order.push(child);
    }
  }
  if (order.length !== steps.size) {
    // Follow unresolved parents until a node repeats, excluding downstream tails.
    let id = [...steps.keys()].find((key) => remaining.get(key)! > 0)!;
    const path = new Map<string, number>();
    while (!path.has(id)) {
      path.set(id, path.size);
      id = parents.get(id)!.find((key) => remaining.get(key)! > 0)!;
    }
    throw new Error(
      'cycle ' + [...[...path.keys()].slice(path.get(id)), id].reverse().join(' -> '),
    );
  }
  if (!confirmDisconnected) {
    const seen = new Set([order[0]!]);
    for (const id of seen) {
      for (const other of [...children.get(id)!, ...parents.get(id)!]) seen.add(other);
    }
    if (seen.size !== steps.size) throw new Error('disconnected graph requires confirmation');
  }
  return { steps, parents, order };
}
