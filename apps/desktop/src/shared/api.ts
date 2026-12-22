import type { FileClient } from './attachments';
import type { AgentClient } from './agents';
import type { RuntimeClient } from './records';
import type { Space } from './space';
export interface Desktop extends RuntimeClient, AgentClient, FileClient {
  customCaption: boolean;
  caption(
    name: string,
    action: 'minimize' | 'toggle' | 'close' | 'state' | 'block' | 'release',
  ): Promise<boolean>;
  onCancelModal(callback: (name: string) => void): () => void;
  load(): Promise<Space | null>;
  save(s: Space): Promise<void>;
  info(): Promise<{ version: string; mode: '本地模拟' }>;
}
declare global {
  interface Window {
    studio: Desktop;
  }
}
