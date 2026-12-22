import { join } from 'node:path';
import type { Archive } from './runtime';
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
  renameSync,
  existsSync,
} from 'node:fs';
import { upgradeInputs, workspace, type Space } from '../shared/space';
export function workspaceStore(file: string) {
  return {
    load(): Space | null {
      return existsSync(file)
        ? upgradeInputs(workspace.parse(JSON.parse(readFileSync(file, 'utf8'))))
        : null;
    },
    save(value: unknown) {
      const data = JSON.stringify(workspace.parse(value));
      if (data.length > 8_000_000) throw new Error('工作区过大');
      writeFileSync(file + '.tmp', data);
      renameSync(file + '.tmp', file);
    },
  };
}
export function runArchive(dir: string): Archive {
  mkdirSync(dir, { recursive: true });
  return {
    contains: (id) => existsSync(join(dir, id + '.json')),
    list: () =>
      readdirSync(dir)
        .filter((n) => /^[a-f0-9-]{36}\.json$/.test(n))
        .map((name) => JSON.parse(readFileSync(join(dir, name), 'utf8'))),
    put(record) {
      const file = join(dir, record.id + '.json');
      writeFileSync(file + '.tmp', JSON.stringify(record));
      renameSync(file + '.tmp', file);
    },
  };
}
