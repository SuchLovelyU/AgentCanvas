import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  Coordinator,
  type Command,
  type Execute,
  type Report,
  type Signal,
  type Workflow,
} from '../src/index.ts';

const chain: Workflow = {
  task: 'one',
  nodes: ['A', 'B'].map((id) => ({ id, role: id, instructions: 'check' })),
  edges: [{ from: 'A', to: 'B' }],
};
function next(engine: Coordinator): Execute {
  const commands = engine.drain();
  assert.equal(commands.length, 1);
  const command = commands[0]!;
  assert.equal(command.type, 'execute');
  return command;
}
function report(
  { runId, nodeId, attemptId, workerId }: Command,
  seq: number,
  signal: Signal,
): Report {
  return { runId, nodeId, attemptId, workerId, seq, eventId: `${attemptId}/${seq}`, ...signal };
}
function complete(engine: Coordinator, c: Command, text = 'ok') {
  engine.receive(report(c, 1, { type: 'started' }));
  engine.receive(report(c, 2, { type: 'succeeded', text }));
  engine.receive(report(c, 3, { type: 'stopped' }));
}
test('T05 invalid workflow has no observable side effects', () => {
  const e = new Coordinator();
  assert.throws(() => e.startRun('x', { ...chain, task: '' }));
  assert.deepEqual(e.listRuns(), []);
  assert.deepEqual(e.drain(), []);
});
test('T10 cancellation wins before commit and reserves the slot until stop', () => {
  const e = new Coordinator(1);
  const id = e.startRun('start', chain);
  const a = next(e);
  e.cancelRun('cancel', id);
  e.cancelRun('cancel', id);
  assert.deepEqual(
    e.drain().map((c) => c.type),
    ['cancel'],
  );
  const other = e.startRun('other', chain);
  e.receive(report(a, 1, { type: 'started' }));
  e.receive(report(a, 2, { type: 'succeeded', text: 'late' }));
  assert.equal(e.getRun(id).status, 'cancelling');
  assert.deepEqual(e.drain(), []);
  e.receive(report(a, 3, { type: 'stopped' }));
  assert.equal(e.getRun(id).status, 'cancelled');
  assert.equal(next(e).runId, other);
  assert.equal(e.getRun(id).nodes[1]!.attempts.length, 0);
  assert.throws(() => e.retryNode('again', id, 'A'));
});
test('T11 replayed commands and terminal events cannot duplicate a node, T10 completion wins', () => {
  const e = new Coordinator();
  const id = e.startRun('start', chain);
  assert.equal(e.startRun('start', structuredClone(chain)), id);
  assert.throws(() => e.startRun('start', { ...chain, task: 'other' }));
  const a = next(e);
  complete(e, a);
  complete(e, a, 'stale');
  const b = next(e);
  assert.equal(b.input.upstream[0]!.text, 'ok');
  complete(e, b);
  e.cancelRun('late', id);
  assert.equal(e.getRun(id).status, 'succeeded');
  assert.deepEqual(e.drain(), []);
});
test('T09/T11 retry keeps both attempts, rejecting old, duplicate and mismatched reports', () => {
  const e = new Coordinator();
  const id = e.startRun('start', chain);
  const a = next(e);
  e.receive(report(a, 1, { type: 'failed', code: 'fixture' }));
  e.receive(report(a, 2, { type: 'stopped' }));
  assert.equal(e.getRun(id).nodes[1]!.status, 'blocked');
  e.retryNode('retry', id, 'A');
  e.retryNode('retry', id, 'A');
  const retry = next(e);
  assert.notEqual(a.attemptId, retry.attemptId);
  assert.deepEqual(a.input, retry.input);
  complete(e, a, 'old');
  e.receive({ ...report(retry, 1, { type: 'started' }), nodeId: 'B' });
  const event = report(retry, 1, { type: 'started' });
  e.receive(event);
  e.receive({ ...report(retry, 2, { type: 'failed', code: 'bad' }), eventId: event.eventId });
  complete(e, retry, 'current');
  assert.equal(next(e).input.upstream[0]!.text, 'current');
  assert.equal(e.getRun(id).nodes[0]!.attempts.length, 2);
});

test('T10 cancellation before transport handoff withdraws the pending command', () => {
  const engine = new Coordinator(1);
  const run = engine.startRun('one', chain);
  const second = engine.startRun('two', chain);
  engine.cancelRun('withdraw', run);
  assert.equal(engine.getRun(run).status, 'cancelled');
  assert.equal(next(engine).runId, second);
});

test('T11 invalid report must not consume the next sequence number', () => {
  const e = new Coordinator();
  const id = e.startRun('start', chain);
  const a = next(e);
  const valid = report(a, 1, { type: 'started' });
  const before = e.getRun(id).cursor;
  for (const value of [
    null,
    { ...valid, type: 'unknown' },
    { ...valid, type: 'failed', code: 17 },
    { ...valid, type: 'succeeded', text: [] },
    { ...valid, eventId: '  ' },
  ]) {
    e.receive(value);
  }
  assert.equal(e.getRun(id).cursor, before);
  complete(e, a);
  assert.equal(next(e).nodeId, 'B');
});

test('T09 missing or blank result blocks downstream after cleanup', () => {
  for (const text of [undefined, '  ']) {
    const e = new Coordinator();
    const id = e.startRun('start', chain);
    const a = next(e);
    if (text === undefined) e.receive(report(a, 1, { type: 'stopped' }));
    else complete(e, a, text);
    assert.equal(e.getRun(id).status, 'failed');
    assert.deepEqual(e.drain(), []);
  }
});
