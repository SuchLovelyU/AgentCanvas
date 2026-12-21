import type { Space } from './space';
export interface Desktop {
  load(): Promise<Space | null>;
  save(s: Space): Promise<void>;
  info(): Promise<{ version: string; mode: '本地模拟' }>;
}
declare global {
  interface Window {
    studio: Desktop;
  }
}
