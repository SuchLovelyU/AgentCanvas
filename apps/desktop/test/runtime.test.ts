import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Runtime } from '../src/main/runtime.ts';
import { example } from '../src/shared/model.ts';
import { config, initial, workspace, upgradeInputs } from '../src/shared/space.ts';
import { workflow, validate } from '../src/shared/graph.ts';
const start = () => ({
  type: 'start',
  command: crypto.randomUUID(),
  flow: example(),
  confirmed: false,
});
test('wiring checks allow drafts but reject cycles and duplicate edges', () => {
  const p = example();
  p.nodes[1]!.instructions = '';
  assert.equal(validate(p, true), '');
  assert.match(validate(p), /交互评审/);
  p.edges.push({ from: 'A', to: 'B' });
  assert.match(validate(p, true), /已存在/);
  p.edges.pop();
  p.edges.push({ from: 'D', to: 'A' });
  assert.match(validate(p, true), /原始输入/);
  p.nodes[0]!.originalInput = false;
  assert.match(validate(p, true), /循环依赖.*汇总验收/);
  assert.equal('positions' in workflow(p), false);
});
test('template and workspace schemas exclude unrelated fields', () => {
  const p = example();
  assert.equal('id' in config(p.nodes[0]!), false);
  assert.equal('session' in workspace.parse({ ...initial(), session: 'dummy' }), false);
  delete p.positions.A;
  assert.throws(() => workspace.parse({ ...initial(), flows: [p] }));
});
test('reject malformed control input and persistence failure before dispatch', async () => {
  const runtime = new Runtime(
    {
      list: () => [],
      put: () => {
        throw Error('disk full');
      },
    },
    () => assert.fail(),
  );
  assert.throws(() => runtime.control({ type: 'unknown' }));
  assert.throws(() => runtime.control(start()), /无法保存/);
  await Promise.resolve();
  assert.deepEqual(runtime.list(), []);
  assert.deepEqual(runtime.active(), []);
});
test('single start receipt and confirmed cancellation', async () => {
  const runtime = new Runtime({ list: () => [], put: () => {} }, () => {});
  const request = start();
  const id = runtime.control(request);
  assert.equal(runtime.control(request), id);
  assert.equal(runtime.list().length, 1);
  runtime.control({ type: 'cancel', command: crypto.randomUUID(), id });
  assert.equal(runtime.list()[0]!.run.status, 'cancelling');
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(runtime.list()[0]!.run.status, 'cancelled');
});
test('a previous session cannot be overwritten by replaying its identifier', () => {
  const runtime = new Runtime(
    { list: () => [], contains: () => true, put: () => assert.fail() },
    () => assert.fail(),
  );
  assert.throws(() => runtime.control(start()), /已归档/);
  assert.equal(runtime.active().length, 0);
});

test('migrate only legacy roots to original input and preserve explicit choices', () => {
  const space = initial();
  const flow = space.flows[0]!;
  delete flow.nodes[0]!.originalInput;
  upgradeInputs(space);
  assert.deepEqual(
    flow.nodes.map((n) => n.originalInput),
    [true, false, false, false],
  );
  flow.nodes[0]!.originalInput = false;
  flow.edges = [];
  upgradeInputs(space);
  assert.ok(flow.nodes.every((n) => !n.originalInput));
});
