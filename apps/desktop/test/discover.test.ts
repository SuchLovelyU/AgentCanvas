import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { discover } from '../src/main/discover.ts';
test('discover stable local resource IDs without exposing skill bodies or MCP parameters', async (t) => {
  const home = await mkdtemp(join(tmpdir(), 'canvas-resources-'));
  t.after(() => rm(home, { recursive: true, force: true }));
  const skill = join(home, '.codex', 'skills', 'sample');
  await mkdir(skill, { recursive: true });
  await writeFile(join(skill, 'SKILL.md'), 'private-content');
  await writeFile(
    join(home, '.codex', 'config.toml'),
    '[mcp_servers.demo]\ncommand="private-command"',
  );
  await writeFile(join(home, '.claude.json'), '{broken');
  const result = await discover(home);
  assert.deepEqual(result.skipped, ['Claude Code']);
  assert.deepEqual(
    result.items.map((r) => [r.kind, r.name]),
    [
      ['Skill', 'sample'],
      ['MCP', 'demo'],
    ],
  );
  assert.doesNotMatch(JSON.stringify(result), /private-/);
  assert.deepEqual(await discover(home), result);
});
