import { join } from 'node:path';
import { mkdirSync } from 'node:fs';
import { open, rename, unlink, type FileHandle } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { attachment, chunkSize } from '../shared/attachments.ts';

export function fileStore(dir: string) {
  mkdirSync(dir, { recursive: true });
  const pending = new Map<string, { handle: FileHandle; remaining: number }>();
  const file = (id: string) => join(dir, z.uuid().parse(id));
  return {
    file,
    async begin(meta: unknown) {
      const item = attachment.parse({
        ...attachment.omit({ id: true }).parse(meta),
        id: randomUUID(),
      });
      const handle = await open(file(item.id) + '.part', 'wx', 0o600);
      pending.set(item.id, { handle, remaining: item.size });
      return item;
    },
    async append(id: string, chunk: Uint8Array) {
      const entry = pending.get(id);
      if (
        !entry ||
        !(chunk instanceof Uint8Array) ||
        chunk.length > chunkSize ||
        chunk.length > entry.remaining
      )
        throw Error('Invalid attachment chunk');
      await entry.handle.writeFile(chunk);
      entry.remaining -= chunk.length;
    },
    async finish(id: string, commit: boolean) {
      const entry = pending.get(id);
      if (!entry) throw Error('Unknown upload');
      pending.delete(id);
      const target = file(id);
      try {
        await entry.handle.close();
        if (commit) {
          if (entry.remaining) throw Error('Incomplete upload');
          await rename(target + '.part', target);
          return;
        }
      } catch (error) {
        await unlink(target + '.part').catch(() => {});
        throw error;
      }
      await unlink(target + '.part');
    },
    async cancel() {
      await Promise.allSettled([...pending.keys()].map((id) => this.finish(id, false)));
    },
  };
}
