import { test } from 'node:test';
import assert from 'node:assert/strict';
import { review, type Request } from '../src/coordinator.ts';

for (const first of ['B', 'C'] as const) {
  test(`wait for both branches, ${first} first`, async () => {
    const gates = { B: Promise.withResolvers<string>(), C: Promise.withResolvers<string>() };
    const seen: Request[] = [];
    const run = review('task', async (request) => {
      seen.push(structuredClone(request));
      const id = request.node;
      if (id === 'B' || id === 'C') return gates[id].promise;
      return id;
    });
    const tick = () => new Promise<void>((resolve) => setImmediate(resolve));
    await tick();
    assert.deepEqual(
      seen.map((r) => r.node),
      ['A', 'B', 'C'],
    );
    gates[first].resolve(first);
    await tick();
    assert.equal(seen.length, 3);
    const last = first === 'B' ? 'C' : 'B';
    gates[last].resolve(last);
    assert.equal(await run, 'D');
    assert.deepEqual(
      seen.map((r) => r.upstream.map((u) => u.text)),
      [[], ['A'], ['A'], ['B', 'C']],
    );
  });
}

test('failure blocks D without explicit retry', async () => {
  const calls: string[] = [];
  await assert.rejects(
    review('task', async ({ node }) => {
      calls.push(node);
      if (node === 'C') throw new Error('simulated');
      return node;
    }),
    /simulated/,
  );
  assert.deepEqual(calls, ['A', 'B', 'C']);
});

test('one authorized retry reuses C input, preserves B and releases D once', async () => {
  const calls: Request[] = [];
  await review(
    'task',
    async (request) => {
      calls.push(request);
      if (request.node === 'C' && request.attempt === 1) throw new Error('simulated');
      return request.node + request.attempt;
    },
    (request) => request.node === 'C',
  );
  assert.deepEqual(
    calls.map((r) => r.node + r.attempt),
    ['A1', 'B1', 'C1', 'C2', 'D1'],
  );
  assert.deepEqual(calls[3], { ...calls[2], attempt: 2 });
  assert.deepEqual(calls[4].upstream, [
    { node: 'B', text: 'B1' },
    { node: 'C', text: 'C2' },
  ]);
});
