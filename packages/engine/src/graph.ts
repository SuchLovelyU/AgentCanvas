export type Step = { id: string; role: string; instructions: string; expectedOutput?: string };
export type Workflow = { task: string; nodes: Step[]; edges: { from: string; to: string }[] };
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
    steps.set(id, step);
    parents.set(id, []);
    children.set(id, new Set());
  }
  for (const { from, to } of graph.edges) {
    if (!steps.has(from) || !steps.has(to)) throw new Error(`missing endpoint ${from} -> ${to}`);
    if (from === to) throw new Error(`self edge ${from}`);
    if (children.get(from)!.has(to)) throw new Error(`duplicate edge ${from} -> ${to}`);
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
