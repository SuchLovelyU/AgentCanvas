import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { setTimeout as delay } from 'node:timers/promises';

// Only locally constructed error codes may cross the logging boundary.
export class Fault extends Error {}
export function category(error: unknown) {
  return error instanceof Fault ? error.message : 'unexpected';
}

// This adapter is the only place that handles untyped wire frames.
type Frame = Record<string, any>;
type Waiter = { resolve: (value: Frame) => void; reject: (error: Fault) => void };
export function connect(cwd: string, program = 'codex') {
  // Config tables merge recursively. Override individual MCP entries and check the result before use.
  const config = join(process.env.CODEX_HOME ?? join(homedir(), '.codex'), 'config.toml');
  const headers = existsSync(config) ? readFileSync(config, 'utf8') : '';
  const servers = new Set(
    [...headers.matchAll(/^\s*\[mcp_servers\."?([\w-]+)"?[.\]]/gm)].map((m) => m[1]),
  );
  const args = [
    'app-server',
    '--stdio',
    '-c',
    'sandbox_mode="read-only"',
    '-c',
    'approval_policy="never"',
    '-c',
    'web_search="disabled"',
    '-c',
    'project_doc_max_bytes=0',
    ...[...servers].flatMap((name) => ['-c', `mcp_servers.${name}.enabled=false`]),
    ...[
      'apps',
      'hooks',
      'plugins',
      'shell_tool',
      'multi_agent',
      'multi_agent_v2',
      'memories',
    ].flatMap((feature) => ['--disable', feature]),
  ];
  const env = { ...process.env };
  // Do not inherit a parent Codex application's session, tool pipes or permissions.
  for (const key of Object.keys(env)) {
    if (/^CODEX_/i.test(key) && !/^CODEX_(HOME|API_KEY)$/i.test(key)) delete env[key];
  }
  const child = spawn(program, args, { cwd, env, windowsHide: true, shell: false });
  const closed = Promise.withResolvers<void>();
  const pending = new Map<number, Waiter>();
  let next = 0;
  let failure: Fault | undefined;
  let receive: (method: string, params: Frame) => void = () => {};
  function fail(code: string) {
    failure ??= new Fault(code);
    for (const waiter of pending.values()) waiter.reject(failure);
    pending.clear();
  }
  child.stderr.resume(); // Diagnostics can contain URLs and account information.
  child.on('error', (error) =>
    fail((error as NodeJS.ErrnoException).code === 'ENOENT' ? 'missing-program-or-cwd' : 'spawn'),
  );
  child.stdout.on('error', () => fail('pipe'));
  child.stderr.on('error', () => fail('pipe'));
  child.stdin.on('error', () => fail('pipe'));
  child.on('close', () => {
    fail('closed');
    closed.resolve();
  });
  function write(frame: Frame) {
    child.stdin.write(JSON.stringify(frame) + '\n');
  }
  const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
  lines.on('error', () => fail('pipe'));
  lines.on('line', (line) => {
    try {
      const msg = JSON.parse(line);
      if (msg.method && msg.id != null) {
        write({ id: msg.id, error: { code: -32601, message: 'Interactive requests disabled' } });
        fail('interactive');
      } else if (msg.method) {
        receive(msg.method, msg.params);
      } else {
        const waiter = pending.get(msg.id);
        if (msg.id === -1 || !waiter) return;
        pending.delete(msg.id);
        if (msg.error) waiter.reject(new Fault(`rpc:${Number(msg.error.code)}`));
        else if (msg.result != null) waiter.resolve(msg.result);
        else waiter.reject(new Fault('malformed'));
      }
    } catch {
      fail('malformed');
    }
  });
  function call(method: string, params: Frame = {}, timeout = 20000): Promise<Frame> {
    if (failure) return Promise.reject(failure);
    const id = ++next;
    const response = Promise.withResolvers<Frame>();
    pending.set(id, response);
    const timer = setTimeout(() => fail(`timeout-${method}`), timeout);
    write({ id, method, params });
    return response.promise.finally(() => clearTimeout(timer));
  }
  return {
    call,
    listen(handler: typeof receive) {
      receive = handler;
    },
    async initialize() {
      await call('initialize', {
        clientInfo: { name: 'agentcanvas_m0', version: '0.1.0' },
        capabilities: {},
      });
      write({ method: 'initialized' });
    },
    // Register a local waiter for terminal notifications, including transport failures.
    terminal(timeout: number) {
      if (failure) throw failure;
      const handle = Promise.withResolvers<Frame>();
      pending.set(-1, handle);
      const timer = setTimeout(() => fail('timeout-turn'), timeout);
      const promise = handle.promise.finally(() => {
        clearTimeout(timer);
        pending.delete(-1);
      });
      promise.catch(() => {}); // A failed turn/start can close the pipe before we await this.
      return { promise, resolve: handle.resolve };
    },
    async close() {
      child.stdin.end();
      const wait = () =>
        Promise.race([closed.promise.then(() => true), delay(12000, false, { ref: false })]);
      if (!(await wait())) {
        child.kill();
        if (!(await wait())) throw new Fault('cleanup-unconfirmed');
        throw new Fault('forced-exit');
      }
    },
  };
}
export type Connection = ReturnType<typeof connect>;
