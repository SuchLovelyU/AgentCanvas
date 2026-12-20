import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { connect, Fault, type Connection } from './rpc.ts';
import { prepare } from './provider.ts';

export async function isolated<T>(run: (cwd: string) => Promise<T>) {
  if (process.platform !== 'win32') throw new Fault('windows-only');
  const root = mkdtempSync(join(tmpdir(), 'agentcanvas-m0-'));
  const cwd = join(root, 'workspace');
  try {
    mkdirSync(cwd);
    return await run(cwd);
  } finally {
    // Only remove directories created by this invocation.
    rmSync(root, { recursive: true, force: true, maxRetries: 3 });
  }
}

export async function managed<T>(cwd: string, run: (client: Connection) => Promise<T>) {
  const client = connect(cwd);
  try {
    await prepare(client);
    return await run(client);
  } finally {
    await client.close();
  }
}
