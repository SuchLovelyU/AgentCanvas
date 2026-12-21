import type { Run, RunEvent } from '@agentcanvas/engine';
import type { Pipeline } from './model.ts';
export type RecordView = {
  id: string;
  flow: Pipeline;
  run: Run;
  events: RunEvent[];
  archived?: boolean;
  saveError?: boolean;
};
export type Request =
  | { type: 'start'; command: string; flow: Pipeline; confirmed: boolean; fail?: string }
  | { type: 'cancel'; command: string; id: string }
  | { type: 'retry'; command: string; id: string; node: string };
export interface RuntimeClient {
  records(): Promise<RecordView[]>;
  control(request: Request): Promise<string>;
  subscribe(cb: (record: RecordView) => void): () => void;
}
