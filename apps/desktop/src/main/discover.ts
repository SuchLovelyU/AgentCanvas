import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { readdir, readFile, stat } from 'node:fs/promises';
import { parse } from 'smol-toml';
import type { Resource } from '../shared/agents.ts';
export async function discover(home: string, codex = join(home, '.codex')) {
  const items: Resource[] = [];
  const skipped: string[] = [];
  function add(kind: Resource['kind'], name: string, source: string, path: string) {
    const id = createHash('sha256')
      .update(JSON.stringify([kind, path, name]))
      .digest('hex');
    items.push({ id, kind, name, source });
  }
  function failure(error: unknown, source: string) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') skipped.push(source);
  }
  async function scan(path: string, source: string, depth: number) {
    try {
      const entries = await readdir(path, { withFileTypes: true });
      if (entries.some((e) => e.isFile() && e.name === 'SKILL.md')) {
        add('Skill', source.split('/').at(-1)!, source, path);
        return;
      }
      if (depth > 0)
        for (const e of entries)
          if (e.isDirectory() && e.name !== 'node_modules' && e.name !== '.git')
            await scan(join(path, e.name), source + '/' + e.name, depth - 1);
    } catch (e) {
      failure(e, source);
    }
  }
  for (const [name, path] of Object.entries({
    Codex: join(codex, 'skills'),
    'Claude Code': join(home, '.claude/skills'),
    'Gemini CLI': join(home, '.gemini/skills'),
    OpenCode: join(home, '.config/opencode/skills'),
    共享: join(home, '.agents/skills'),
  }))
    await scan(path, name, 3);
  // Restrict plugin discovery to installed skill directories, not plugin source trees.
  const cache = join(codex, 'plugins/cache');
  async function dirs(path: string) {
    try {
      return (await readdir(path, { withFileTypes: true }))
        .filter((e) => e.isDirectory())
        .map((e) => e.name);
    } catch (e) {
      failure(e, 'Codex 插件');
      return [];
    }
  }
  for (const market of await dirs(cache))
    for (const plugin of await dirs(join(cache, market))) {
      const root = join(cache, market, plugin);
      const version = (await dirs(root)).sort((a, b) =>
        b.localeCompare(a, 'en', { numeric: true }),
      )[0];
      if (version) await scan(join(root, version, 'skills'), 'Codex 插件/' + plugin, 2);
    }
  for (const [source, path, key] of [
    ['Codex', join(codex, 'config.toml'), 'mcp_servers'],
    ['Claude Code', join(home, '.claude.json'), 'mcpServers'],
    ['Gemini CLI', join(home, '.gemini/settings.json'), 'mcpServers'],
    ['OpenCode', join(home, '.config/opencode/opencode.json'), 'mcp'],
    ['Cursor', join(home, '.cursor/mcp.json'), 'mcpServers'],
  ] as const) {
    try {
      const info = await stat(path);
      if (!info.isFile() || info.size > 8_000_000) {
        skipped.push(source);
        continue;
      }
      const text = await readFile(path, 'utf8');
      const map = (key === 'mcp_servers' ? parse(text) : JSON.parse(text))?.[key];
      if (map && typeof map === 'object')
        for (const name of Object.keys(map)) add('MCP', name, source, path);
    } catch (e) {
      failure(e, source);
    }
  }
  return { items, skipped: [...new Set(skipped)] };
}
