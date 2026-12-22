import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, stat, realpath } from 'node:fs/promises';
import { join, dirname, delimiter, isAbsolute } from 'node:path';
import { homedir } from 'node:os';
import type { Provider, LocalAgent, Installation } from '../shared/agents.ts';
const run = promisify(execFile);
export const tools = {
  codex: ['codex', '@openai/codex'],
  claudecode: ['claude', '@anthropic-ai/claude-code'],
  geminicli: ['gemini', '@google/gemini-cli'],
  opencode: ['opencode', 'opencode-ai'],
} as const;
const win = process.platform === 'win32';
const registry = 'https://registry.npmjs.org/';
const paths = () => [
  ...new Set(
    [
      ...(process.env.PATH ?? '').split(delimiter),
      join(homedir(), '.local/bin'),
      join(homedir(), '.opencode/bin'),
      ...(win && process.env.APPDATA ? [join(process.env.APPDATA, 'npm')] : []),
    ].filter((p) => isAbsolute(p) && !/[\\/]node_modules[\\/]\.bin/i.test(p)),
  ),
];
const exists = async (path: string) =>
  stat(path).then(
    (s) => s.isFile(),
    () => false,
  );
async function npm(dirs: string[]) {
  for (const dir of dirs) {
    const node = join(dir, win ? 'node.exe' : 'node');
    if (!(await exists(node))) continue;
    const cli = win
      ? join(dir, 'node_modules/npm/bin/npm-cli.js')
      : await realpath(join(dir, 'npm')).catch(() => '');
    if (!cli || !(await exists(cli))) continue;
    const args = { cwd: homedir(), windowsHide: true, timeout: 12000 };
    const prefix = (await run(node, [cli, 'prefix', '-g'], args)).stdout.trim();
    if (isAbsolute(prefix)) return { node, cli, prefix };
  }
  throw Error('npm');
}
// Codex Desktop adds its bundled CLI to child processes, not to the user's PATH.
async function storeResources() {
  if (!win || !process.env.SystemRoot) return;
  try {
    const { stdout } = await run(
      join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe'),
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        "[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-AppxPackage -Name OpenAI.Codex | Where-Object PackageFamilyName -eq 'OpenAI.Codex_2p2nqsd0c76g0' | Select-Object -First 1 -ExpandProperty InstallLocation",
      ],
      { windowsHide: true, timeout: 6000, cwd: homedir() },
    );
    const root = stdout.trim();
    if (isAbsolute(root)) return join(root, 'app/resources');
  } catch {
    // PATH scanning still works on machines without AppX or PowerShell.
  }
}
export async function scan(agent: Provider, dirs?: string[]): Promise<LocalAgent> {
  const installed = agent === 'codex' && !dirs ? await storeResources() : undefined;
  const candidates = dirs ?? paths();
  const bundled = installed && join(installed, 'codex.exe').toLowerCase();
  const [bin, pkg] = tools[agent];
  const copies: Installation[] = [];
  const seen = new Set<string>();
  for (const dir of installed ? [...candidates, installed] : candidates) {
    for (const ext of win ? ['.exe', '.cmd', '.ps1'] : ['']) {
      const path = join(dir, bin + ext);
      if (!(await exists(path))) continue;
      const actual = await realpath(path).catch(() => path);
      const id = win ? actual.toLowerCase() : actual;
      if (seen.has(id)) break;
      seen.add(id);
      const manifest = join(win ? dir : join(dir, '../lib'), 'node_modules', pkg, 'package.json');
      let source: Installation['source'] = 'PATH';
      let version: string | undefined;
      try {
        const data = JSON.parse(await readFile(manifest, 'utf8'));
        if (data.name === pkg && typeof data.version === 'string' && ext !== '.exe') {
          source = 'npm';
          version = data.version;
        }
      } catch {}
      if (
        win &&
        agent === 'codex' &&
        ext === '.exe' &&
        (id === bundled ||
          (id.startsWith(
            join(
              process.env.ProgramFiles ?? 'C:/Program Files',
              'WindowsApps',
              'OpenAI.Codex_',
            ).toLowerCase(),
          ) &&
            /_2p2nqsd0c76g0\\app\\resources\\codex\.exe$/i.test(actual)))
      )
        source = 'Store';
      if (
        win &&
        process.env.LOCALAPPDATA &&
        actual
          .toLowerCase()
          .startsWith(
            join(process.env.LOCALAPPDATA, 'Microsoft/WinGet/Packages').toLowerCase() + '\\',
          ) &&
        agent === 'claudecode' &&
        /WinGet\\Packages\\Anthropic\.ClaudeCode_/i.test(actual)
      )
        source = 'WinGet';
      if (source === 'Store' || source === 'WinGet')
        try {
          version = (
            await run(actual, ['--version'], { windowsHide: true, timeout: 4500, cwd: homedir() })
          ).stdout.match(/\d+\.\d+\.\d+/)?.[0];
        } catch {}
      copies.push({ source, path, version });
      break;
    }
  }
  return { agent, copies };
}
export async function inventory() {
  return Promise.all((Object.keys(tools) as Provider[]).map((agent) => scan(agent)));
}
export async function versions() {
  return Promise.all(
    (Object.keys(tools) as Provider[]).map(async (agent) => {
      try {
        const response = await fetch(registry + tools[agent][1].replace('/', '%2f') + '/latest', {
          signal: AbortSignal.timeout(6500),
        });
        if (response.ok) {
          const { version } = (await response.json()) as { version: string };
          if (/^\d+\.\d+\.\d+$/.test(version)) return { agent, version };
        }
      } catch {}
      return { agent };
    }),
  );
}
export function installArgs(agent: Provider) {
  return [
    'install',
    '--global',
    tools[agent][1] + '@latest',
    '--registry=' + registry,
    '--no-fund',
    '--no-audit',
    '--fetch-retries=1',
  ];
}
let busy = false;
export async function manage(
  agent: Provider,
  path: string | undefined,
  confirm: (description: string) => Promise<boolean>,
  store: () => Promise<void>,
  dirs?: string[],
) {
  if (busy || !Object.hasOwn(tools, agent)) throw Error('invalid');
  busy = true;
  try {
    const { copies } = await scan(agent, dirs);
    const item = copies.find((x) => x.path === path);
    if (path !== undefined ? !item : copies.length > 0) throw Error('changed');
    if (item?.source === 'Store') {
      await store();
      return 'store';
    }
    const options = { cwd: homedir(), windowsHide: true, timeout: 180000, maxBuffer: 2_000_000 };
    if (item?.source === 'WinGet') {
      if (!(await confirm('winget upgrade --id Anthropic.ClaudeCode\n' + item.path)))
        return 'cancelled';
      await run(
        join(process.env.LOCALAPPDATA!, 'Microsoft/WindowsApps/winget.exe'),
        [
          'upgrade',
          '--exact',
          '--id',
          'Anthropic.ClaudeCode',
          '--source',
          'winget',
          '--disable-interactivity',
        ],
        options,
      );
    } else {
      if (item && item.source !== 'npm') return 'external';
      const env = await npm(dirs ?? paths()).catch(() => null);
      if (!env) return 'npm';
      if (
        item &&
        (await realpath(dirname(item.path))) !==
          (await realpath(win ? env.prefix : join(env.prefix, 'bin')))
      )
        return 'external';
      const args = installArgs(agent);
      if (!(await confirm('npm ' + args.slice(0, 3).join(' ') + '\n' + env.prefix)))
        return 'cancelled';
      await run(env.node, [env.cli, ...args], options);
    }
    return 'done';
  } finally {
    busy = false;
  }
}
