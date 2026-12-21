import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Simulation, review } from '../simulation/harness.ts';
import type { RunEvent } from '../src/index.ts';

const noisy = { transport: 'json', delayMs: 15, duplicate: true } as const;
test('T12 reconnect replays worker reports and client cursors without re-execution', async () => {
  const sim = new Simulation(noisy);
  const e = sim.engine;
  const live: RunEvent[] = [];
  const unsubscribe = e.subscribe((event) => live.push(event));
  const id = e.startRun('submit', review());
  sim.until(6000);
  await Promise.resolve();
  unsubscribe();
  const cursor = e.getRun(id).cursor;
  assert.equal(live.length, cursor);
  sim.connect(false);
  sim.until(18000);
  assert.equal(e.getRun(id).status, 'uncertain');
  assert.deepEqual(
    sim.calls.map((c) => c.nodeId),
    ['A', 'B', 'C'],
  );
  sim.connect(true);
  sim.finish();
  assert.equal(e.getRun(id).status, 'succeeded');
  assert.deepEqual(
    sim.calls.map((c) => c.nodeId),
    ['A', 'B', 'C', 'D'],
  );
  const inspections = sim.commands.filter((c) => c.type === 'inspect');
  assert.deepEqual([...new Set(inspections.map((c) => c.nodeId))], ['B', 'C']);
  assert.ok(inspections.every((c) => c.afterSeq === 1));
  const tail = e.eventsAfter(id, cursor);
  const all = e.eventsAfter(id);
  await Promise.resolve();
  assert.deepEqual([...live, ...tail], all);
  assert.deepEqual(
    all.map((e) => e.cursor),
    all.map((_, i) => i + 1),
  );
  const reports = all.filter((e) => e.type === 'report').map((e) => e.report);
  assert.equal(reports.length, 12);
  assert.equal(new Set(reports.map((r) => r.eventId)).size, 12);
  assert.deepEqual(e.eventsAfter(id, all.length), []);
  assert.throws(() => e.eventsAfter(id, all.length + 1));
});

test('T12 gap in worker seq triggers inspect and holds the slot until replay', () => {
  const sim = new Simulation({ ...noisy, dropFirstResult: true });
  const id = sim.engine.startRun('start', review());
  sim.until(4031);
  assert.equal(sim.engine.getRun(id).status, 'uncertain');
  assert.equal(sim.calls.length, 1);
  sim.finish();
  assert.ok(sim.commands.some((c) => c.type === 'inspect' && c.afterSeq === 1));
  assert.equal(sim.calls.length, 4);
  assert.equal(sim.engine.getRun(id).status, 'succeeded');
});

test('T12 interrupt while offline, reconcile one finished branch and stop the other', () => {
  const sim = new Simulation(noisy);
  const engine = sim.engine;
  const id = engine.startRun('start', review());
  sim.until(5000);
  sim.connect(false);
  sim.until(13000);
  engine.cancelRun('cancel', id);
  assert.equal(engine.getRun(id).status, 'cancelling');
  sim.connect(true);
  sim.until(13015);
  assert.equal(engine.getRun(id).status, 'cancelling');
  sim.finish();
  const run = engine.getRun(id);
  assert.equal(run.status, 'cancelled');
  assert.deepEqual(
    run.nodes.map((n) => n.status),
    ['succeeded', 'cancelled', 'cancelled', 'cancelled'],
  );
  assert.equal(run.nodes[1]!.attempts[0]!.result, undefined);
  assert.equal(sim.calls.length, 3);
});

test('T12 reconnect before completion verifies a live attempt', () => {
  const sim = new Simulation(noisy);
  const id = sim.engine.startRun('start', review());
  sim.until(1000);
  sim.connect(false);
  sim.until(2000);
  sim.connect(true);
  sim.until(2200);
  assert.equal(sim.engine.getRun(id).status, 'running');
  assert.ok(
    sim.engine.eventsAfter(id).some((e) => e.type === 'report' && e.report.type === 'progress'),
  );
  sim.finish();
  assert.equal(sim.calls.length, 4);
});

test('T12 no worker evidence for an in-flight dispatch keeps the run uncertain', () => {
  const sim = new Simulation({ ...noisy, limit: 1 });
  const id = sim.engine.startRun('start', review());
  sim.until(1);
  sim.connect(false);
  sim.until(100);
  sim.connect(true);
  sim.finish();
  assert.equal(sim.engine.getRun(id).status, 'uncertain');
  sim.engine.startRun('other', review());
  sim.finish();
  assert.deepEqual(sim.calls, []);
  assert.ok(sim.commands.every((c) => c.type === 'inspect'));
});
