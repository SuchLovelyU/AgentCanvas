import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { prepare, thread, turn, usageOf } from '../src/provider.ts';
import { category, connect, type Connection } from '../src/rpc.ts';

const settings = { model: 'test', effort: 'low' };
const safe = {
  model: 'test',
  reasoningEffort: 'low',
  cwd: process.cwd(),
  thread: { id: 'one' },
  sandbox: { type: 'readOnly', networkAccess: false },
  approvalPolicy: 'never',
};
const stub = (response: object) => ({ call: async () => response }) as unknown as Connection;

test('wrong cwd, model or permissions fail closed', async () => {
  for (const change of [
    { cwd: process.cwd() + '/other' },
    { model: 'other' },
    { approvalPolicy: 'on-request' },
    { sandbox: { type: 'workspaceWrite' } },
    { sandbox: { type: 'readOnly', networkAccess: true } },
  ]) {
    await assert.rejects(
      thread(stub({ ...safe, ...change }), process.cwd(), 'test', settings),
      /thread-policy|model-config/,
    );
  }
});

test('preflight stops for an active tool or missing account', async () => {
  const features = Object.fromEntries(
    ['multi_agent', 'multi_agent_v2', 'shell_tool', 'apps', 'memories', 'plugins', 'hooks'].map(
      (k) => [k, false],
    ),
  );
  for (const enabled of [true, false]) {
    const config = { web_search: 'disabled', features, mcp_servers: { test: { enabled } } };
    const client = { ...stub({ config }), initialize: async () => {} };
    await assert.rejects(prepare(client), enabled ? /unsafe-tools/ : /login/);
  }
});

test('unknown usage stays null and untrusted errors are hidden', () => {
  assert.equal(usageOf({ totalTokens: 5 }), null);
  assert.equal(category(new Error('private text')), 'unexpected');
});

// Notifications can arrive before turn/start returns. The terminal event decides success.
function stream(status: string, answer: string, turnId = 't') {
  const terminal = Promise.withResolvers<Record<string, unknown>>();
  let emit: Parameters<Connection['listen']>[0];
  return {
    ...stub({}),
    terminal: () => terminal,
    listen(handler) {
      emit = handler;
    },
    async call(method) {
      if (method === 'turn/interrupt') return {};
      const ids = { threadId: 'one', turnId: 't' };
      emit('turn/started', { threadId: 'one', turn: { id: 't' } });
      emit('item/agentMessage/delta', ids);
      const item = { type: 'agentMessage', phase: 'final_answer', text: answer };
      emit('item/completed', { ...ids, item });
      emit('item/completed', { ...ids, threadId: 'other', item: { ...item, text: 'foreign' } });
      emit('item/completed', { ...ids, turnId: 'stale', item: { ...item, text: 'stale' } });
      emit('item/completed', { ...ids, item: { ...item, phase: 'commentary', text: 'progress' } });
      emit('turn/completed', { threadId: 'one', turn: { id: 't', status } });
      return { turn: { id: turnId } };
    },
  } satisfies Connection;
}

test('only the matching final message is returned', async () => {
  const reply = await turn(stream('completed', 'result'), 'one', 'task', settings, () => {});
  assert.equal(reply.answer, 'result');
  assert.equal(reply.usage, null);
});

test('missing output, failed status and mismatched turn block handoff', async () => {
  const run = (status: string, answer: string, id?: string) =>
    turn(stream(status, answer, id), 'one', 'task', settings, () => {});
  await assert.rejects(run('completed', ''), /empty-output/);
  await assert.rejects(run('failed', 'x'), /turn-failed/);
  await assert.rejects(run('completed', 'x', 'wrong'), /turn-mismatch/);
});

test('interrupt acknowledgement alone cannot prove cancellation', async () => {
  const run = (status: string) =>
    turn(stream(status, 'x'), 'one', 'task', settings, () => {}, true);
  await assert.rejects(run('completed'), /cancel-unconfirmed/);
  await run('interrupted');
});

test('recompute overlap and verify the published trace offline', () => {
  const sample = JSON.parse(readFileSync(new URL('../samples/live.json', import.meta.url), 'utf8'));
  const time = (node: string, event: string): number =>
    sample.events.find((e: { node: string; event: string }) => e.node === node && e.event === event)
      .ms;
  const overlap =
    Math.min(time('B', 'completed'), time('C', 'completed')) -
    Math.max(time('B', 'started'), time('C', 'started'));
  assert.equal(overlap, sample.results.overlapMs);
  assert.ok(overlap > 0);
  for (const branch of ['B', 'C']) {
    assert.ok(time('A', 'verified') <= time(branch, 'started'));
    assert.ok(time(branch, 'verified') <= time('D', 'started'));
    assert.ok(sample.answers[branch].includes(sample.answers.A.split('\n')[0]));
    assert.ok(sample.answers.D.includes(sample.answers[branch].split('\n')[0]));
  }
  assert.ok(time('cancel', 'interrupted') <= time('cancel', 'closed'));
});

test('missing executable or workspace releases pending initialization', async () => {
  for (const [cwd, program] of [
    [process.cwd(), 'missing-agentcanvas-m0-binary'],
    [process.cwd() + '/missing-m0-dir', process.execPath],
  ]) {
    const client = connect(cwd, program);
    try {
      await assert.rejects(client.initialize(), /missing-program-or-cwd/);
    } finally {
      await client.close();
    }
  }
});
