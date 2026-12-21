import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import { workspace, type Space } from '../shared/space';
export function workspaceStore(file: string) {
  return {
    load(): Space | null {
      return existsSync(file) ? workspace.parse(JSON.parse(readFileSync(file, 'utf8'))) : null;
    },
    save(value: unknown) {
      const data = JSON.stringify(workspace.parse(value));
      if (data.length > 8_000_000) throw new Error('工作区过大');
      writeFileSync(file + '.tmp', data);
      renameSync(file + '.tmp', file);
    },
  };
}
