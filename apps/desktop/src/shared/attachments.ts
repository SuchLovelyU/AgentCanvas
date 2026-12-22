import { z } from 'zod';
export const attachment = z.object({
  id: z.uuid(),
  name: z
    .string()
    .min(1)
    .max(512)
    .regex(/^[^\\/\x00-\x1f]+$/),
  size: z.int().nonnegative(),
  type: z.string().max(160),
});
export type Attachment = z.infer<typeof attachment>;
export const chunkSize = 4 * 1024 * 1024;
export interface FileClient {
  beginFile: (meta: Omit<Attachment, 'id'>) => Promise<Attachment>;
  appendFile: (id: string, chunk: Uint8Array) => Promise<void>;
  finishFile: (id: string, commit: boolean) => Promise<void>;
  exportFile: (file: Attachment) => Promise<void>;
}
