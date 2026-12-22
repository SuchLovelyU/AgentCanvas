import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { copyFile, writeFile, readFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { scan, manage } from '../src/main/installations.ts';
test('local installation requires consent and upgrades only the selected npm prefix', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'canvas-agent-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const windows = process.platform === 'win32';
  const bin = windows ? root : join(root, 'bin');
  const cli = windows ? join(bin, 'node_modules/npm/bin/npm-cli.js') : join(bin, 'npm');
  await mkdir(dirname(cli), { recursive: true });
  await copyFile(process.execPath, join(bin, windows ? 'node.exe' : 'node'));
  const log = join(root, 'actions.json');
  await writeFile(
    cli,
    `if(process.argv[2]==='prefix')console.log(${JSON.stringify(root)});else require('node:fs').writeFileSync(${JSON.stringify(log)},JSON.stringify(process.argv.slice(2)))`,
  );
  const store = async () => assert.fail('unexpected Store call');
  const yes = async () => true;
  assert.equal(await manage('codex', undefined, async () => false, store, [bin]), 'cancelled');
  await assert.rejects(readFile(log));
  assert.equal(await manage('codex', undefined, yes, store, [bin]), 'done');
  assert.deepEqual(JSON.parse(await readFile(log, 'utf8')).slice(0, 3), [
    'install',
    '--global',
    '@openai/codex@latest',
  ]);
  const manifest = join(
    windows ? bin : join(root, 'lib'),
    'node_modules',
    '@openai/codex/package.json',
  );
  await mkdir(dirname(manifest), { recursive: true });
  await writeFile(manifest, JSON.stringify({ name: '@openai/codex', version: '1.0.0' }));
  const path = join(bin, windows ? 'codex.cmd' : 'codex');
  await writeFile(path, '');
  assert.deepEqual((await scan('codex', [bin, bin])).copies, [
    { path, source: 'npm', version: '1.0.0' },
  ]);
  await assert.rejects(manage('codex', join(root, 'wrong'), yes, store, [bin]));
  await assert.rejects(manage('codex', undefined, yes, store, [bin]));
  assert.equal(await manage('codex', path, yes, store, [bin]), 'done');
});

test(
  'Store Codex is discovered without inheriting the desktop PATH',
  { skip: process.platform !== 'win32' },
  async (t) => {
    const previous = process.env.PATH ?? '';
    const store = previous
      .split(';')
      .find((dir) => /WindowsApps\\OpenAI\.Codex_.*\\app\\resources$/i.test(dir));
    if (!store) return t.skip('No Store CLI on the parent PATH');
    t.after(() => {
      process.env.PATH = previous;
    });
    process.env.PATH = previous
      .split(';')
      .filter((dir) => !/codex/i.test(dir))
      .join(';');
    const copies = (await scan('codex')).copies.filter((item) => item.source === 'Store');
    assert.equal(copies.length, 1);
    assert.equal(copies[0]!.path.toLowerCase(), join(store, 'codex.exe').toLowerCase());
  },
);
