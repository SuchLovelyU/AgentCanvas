import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compile, type Workflow } from '../src/graph.ts';

const graph: Workflow = {
  task: 'review',
  nodes: ['A', 'B', 'C'].map((id) => ({ id, role: id, instructions: 'check' })),
  edges: [
    { from: 'C', to: 'B' },
    { from: 'A', to: 'B' },
  ],
};

test('T05 validate before scheduling, report the offending node or edge', () => {
  assert.throws(() => compile({ ...graph, task: ' ' }), /task/);
  assert.throws(() => compile({ ...graph, nodes: [] }), /empty/);
  assert.throws(
    () => compile({ ...graph, nodes: [...graph.nodes, graph.nodes[0]!] }),
    /duplicate node A/,
  );
  for (const key of ['instructions', 'role']) {
    const broken = structuredClone(graph);
    broken.nodes[0]![key as 'role' | 'instructions'] = ' ';
    assert.throws(() => compile(broken), /node A/);
  }
  const add = (from: string, to: string) =>
    compile({ ...graph, edges: [...graph.edges, { from, to }] });
  assert.throws(() => add('A', 'A'), /self.*A/);
  assert.throws(() => add('C', 'B'), /duplicate.*C.*B/);
  assert.throws(() => add('A', 'Z'), /endpoint.*Z/);
  assert.throws(() => add('B', 'A'), /cycle.*A.*B/);
});

test('a disconnected component requires explicit confirmation', () => {
  const separate = { ...graph, edges: [] };
  assert.throws(() => compile(separate), /disconnected/);
  assert.deepEqual(compile(separate, true).order, ['A', 'B', 'C']);
});

test('topological order and saved input order are independent', () => {
  const plan = compile(graph);
  assert.deepEqual(plan.order, ['A', 'C', 'B']);
  assert.deepEqual(plan.parents.get('B'), ['C', 'A']);
});
