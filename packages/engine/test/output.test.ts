import assert from 'node:assert/strict';
import test from 'node:test';
import { compile, type Link, type Step } from '../src/graph.ts';
import { validOutput, projectOutput } from '../src/output.ts';
const source: Step = {
  id: 'a',
  role: 'writer',
  instructions: 'write',
  outputs: [
    { name: 'risks', type: 'list' },
    { name: 'score', type: 'number' },
    { name: 'ready', type: 'boolean' },
  ],
};
const target: Step = { id: 'b', role: 'reader', instructions: 'read' };
const edge = { from: 'a', to: 'b' };
function check(link: Partial<Link>, a = source, b = target) {
  return compile({ task: 'test', nodes: [a, b], edges: [{ ...edge, ...link }] });
}
test('reject incompatible interactions and stale field references', () => {
  assert.throws(() => check({}, source, { ...target, accepts: ['review'] }), /未接受/);
  assert.throws(() => check({ kind: 'review', fields: ['score'] }), /审查/);
  assert.throws(() => check({ kind: 'sequence', fields: ['result'] }), /顺序/);
  assert.throws(() => check({ kind: 'data', fields: [] }), /至少/);
  assert.throws(() => check({ fields: ['removed'] }), /缺少/);
  assert.throws(() => check({ fields: ['score', 'score'] }), /重复/);
});
test('reject reserved, duplicate and invalid output names', () => {
  for (const name of ['result', 'constructor', '__proto__', 'score', '1invalid'])
    assert.throws(
      () => check({}, { ...source, outputs: [...source.outputs!, { name, type: 'text' }] }),
      /contract/,
    );
});
const payload = { result: 'ok', risks: ['risk'], score: 0, ready: false };
test('validate typed output including false and zero', () => {
  assert.ok(validOutput(JSON.stringify(payload), source.outputs));
  for (const patch of [
    { score: '1' },
    { risks: [1] },
    { ready: undefined },
    { result: ' ' },
    { extra: 1 },
  ])
    assert.equal(validOutput(JSON.stringify({ ...payload, ...patch }), source.outputs), false);
  assert.equal(validOutput('plain', source.outputs), false);
});
test('only transmit chosen fields and keep legacy text unchanged', () => {
  assert.ok(validOutput('plain'));
  assert.equal(projectOutput('plain', target, edge), 'plain');
  const text = JSON.stringify(payload);
  assert.equal(projectOutput(text, source, edge), 'ok');
  assert.deepEqual(JSON.parse(projectOutput(text, source, { ...edge, fields: ['risks'] })), {
    risks: ['risk'],
  });
});
