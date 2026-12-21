import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Simulation, review } from '../simulation/harness.ts';

for (const transport of ['direct', 'json'] as const) {
  for (const swap of [false, true])
    test(`T06 ${transport} ${swap ? 'C' : 'B'} finishes first`, () => {
      const sim = new Simulation({ transport, swap });
      const id = sim.engine.startRun('start', review());
      sim.finish();
      assert.equal(sim.engine.getRun(id).status, 'succeeded');
      assert.deepEqual(
        sim.calls.map((c) => [c.nodeId, c.at]),
        [
          ['A', 0],
          ['B', 4000],
          ['C', 4000],
          ['D', 16000],
        ],
      );
      assert.deepEqual(
        sim.calls[3]!.input.upstream.map((u) => u.nodeId),
        ['B', 'C'],
      );
      assert.equal(sim.engine.getRun(id).endedAt, 21000);
    });
  for (const limit of [1, 2])
    test(`T07 ${transport} two records share ${limit} slot(s)`, () => {
      const sim = new Simulation({ transport, limit });
      const first = sim.engine.startRun('one', review('one'));
      const second = sim.engine.startRun('two', review('two'));
      sim.finish();
      assert.equal(sim.peak, limit);
      assert.equal(sim.calls.length, 8);
      for (const c of sim.calls) {
        const task = c.runId === first ? 'one' : 'two';
        assert.equal(c.input.task, task);
        for (const source of c.input.upstream)
          assert.equal(source.text, `${task}/${source.nodeId}`);
      }
      assert.deepEqual(
        sim.calls.slice(0, 2).map((c) => c.runId),
        [first, second],
      );
      assert.equal(new Set(sim.calls.map((c) => c.workspaceRef)).size, 8);
      assert.equal(sim.engine.getRun(second).status, 'succeeded');
    });
}

test('T08 caller, observer and subsequent workflow edits cannot mutate the submitted snapshot', () => {
  const sim = new Simulation();
  const graph = review();
  const first = sim.engine.startRun('one', graph);
  sim.until(2000);
  graph.nodes[2]!.instructions = 'changed';
  graph.edges = graph.edges.filter((e) => e.to !== 'C');
  const view = sim.engine.getRun(first);
  view.workflow.task = 'mutation';
  view.nodes[0]!.attempts[0]!.command.input.task = 'mutation';
  const second = sim.engine.startRun('two', graph);
  sim.finish();
  const before = sim.engine.getRun(first),
    after = sim.engine.getRun(second);
  const c = before.nodes[2]!.attempts[0]!.command.input;
  const changed = after.nodes[2]!.attempts[0]!.command.input;
  assert.equal(before.workflow.task, review().task);
  assert.equal(before.nodes[0]!.attempts[0]!.command.input.task, review().task);
  assert.notEqual(c.instructions, 'changed');
  assert.equal(c.upstream.length, 1);
  assert.equal(changed.instructions, 'changed');
  assert.deepEqual(changed.upstream, []);
});

test('T09 partial failure keeps B and restarts only C before joining', () => {
  const sim = new Simulation({ failFirstC: true });
  const id = sim.engine.startRun('start', review());
  sim.finish();
  assert.equal(sim.engine.getRun(id).status, 'failed');
  assert.equal(sim.engine.getRun(id).nodes[3]!.status, 'blocked');
  sim.engine.retryNode('retry', id, 'C');
  sim.finish();
  assert.deepEqual(
    sim.calls.map((c) => c.nodeId),
    ['A', 'B', 'C', 'C', 'D'],
  );
  const run = sim.engine.getRun(id);
  assert.equal(run.status, 'succeeded');
  assert.deepEqual(
    run.nodes[2]!.attempts.map((a) => a.status),
    ['failed', 'succeeded'],
  );
  assert.equal(sim.calls[4]!.input.upstream[1]!.attemptId, sim.calls[3]!.attemptId);
});

test('T06 one slot runs the four steps in 29 seconds', () => {
  const sim = new Simulation({ limit: 1 });
  const id = sim.engine.startRun('single', review());
  sim.finish();
  assert.equal(sim.engine.getRun(id).endedAt, 29000);
  assert.equal(sim.peak, 1);
});

test('T06 multiple roots and exits follow graph edges, with explicit input order', () => {
  const sim = new Simulation({ transport: 'json', duplicate: true });
  const graph = {
    task: 'inspect',
    nodes: ['Y', 'X', 'M', 'Z', 'P'].map((id) => ({
      id,
      role: id,
      instructions: 'check',
      expectedOutput: 'summary',
    })),
    edges: [
      { from: 'Y', to: 'M' },
      { from: 'X', to: 'M' },
      { from: 'M', to: 'P' },
      { from: 'M', to: 'Z' },
    ],
  };
  const id = sim.engine.startRun('start', graph);
  sim.finish();
  assert.deepEqual(
    sim.calls.map((c) => c.nodeId),
    ['X', 'Y', 'M', 'P', 'Z'],
  );
  assert.deepEqual(
    sim.calls[2]!.input.upstream.map((s) => s.nodeId),
    ['Y', 'X'],
  );
  assert.equal(sim.calls[2]!.input.expectedOutput, 'summary');
  assert.equal(sim.engine.getRun(id).status, 'succeeded');
});

test('T09 early C failure blocks descendants while the independent branch finishes', () => {
  const sim = new Simulation({ swap: true, failFirstC: true });
  const graph = review();
  graph.nodes.push({ id: 'E', role: 'E', instructions: 'check' });
  graph.edges.push({ from: 'D', to: 'E' });
  const id = sim.engine.startRun('start', graph);
  sim.until(12500);
  const midway = sim.engine.getRun(id);
  assert.equal(midway.status, 'running');
  assert.deepEqual(
    midway.nodes.map((n) => n.status),
    ['succeeded', 'running', 'failed', 'blocked', 'blocked'],
  );
  sim.finish();
  assert.equal(sim.engine.getRun(id).status, 'failed');
  sim.engine.retryNode('again', id, 'C');
  sim.finish();
  assert.equal(sim.engine.getRun(id).status, 'succeeded');
  assert.deepEqual(
    sim.calls.map((c) => c.nodeId),
    ['A', 'B', 'C', 'C', 'D', 'E'],
  );
});
