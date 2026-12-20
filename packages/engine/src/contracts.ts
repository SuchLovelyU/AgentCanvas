import type { Workflow } from './graph.ts';

export type Address = { runId: string; nodeId: string; attemptId: string; workerId: 'local' };
export type Input = {
  task: string;
  role: string;
  instructions: string;
  expectedOutput?: string;
  upstream: { nodeId: string; attemptId: string; text: string }[];
};
type Envelope = Address & { protocolVersion: 1; commandId: string };
export type Execute = Envelope & {
  type: 'execute';
  input: Input;
  workspaceRef: string;
  policy: { mode: 'read-only'; timeoutMs: number };
};
export type Command =
  | Execute
  | (Envelope & { type: 'cancel' })
  | (Envelope & { type: 'inspect'; afterSeq: number });
export type Outcome = { type: 'succeeded'; text: string } | { type: 'failed'; code: string };
export type Signal =
  | { type: 'started' }
  | { type: 'progress'; text: string }
  | Outcome
  | { type: 'stopped' };
export type Report = Address & { eventId: string; seq: number } & Signal;
export type Status = 'running' | 'uncertain' | 'cancelling' | 'cancelled' | 'succeeded' | 'failed';
export type NodeStatus = Status | 'waiting' | 'ready' | 'blocked';
export type Attempt = {
  command: Execute;
  dispatchedAt: number;
  startedAt?: number;
  endedAt?: number;
  seq: number;
  status: Status;
  result?: Outcome;
};
export type NodeRun = { nodeId: string; status: NodeStatus; attempts: Attempt[] };
export type Run = {
  runId: string;
  workflow: Workflow;
  nodes: NodeRun[];
  status: Status;
  cursor: number;
  createdAt: number;
  endedAt?: number;
};
export type Change =
  | { type: 'submitted' | 'cancelRequested' }
  | { type: 'retry' | 'ready' | 'blocked' | 'waiting'; nodeId: string }
  | { type: 'dispatched' | 'uncertain'; nodeId: string; attemptId: string }
  | { type: 'report'; report: Report }
  | { type: 'status'; status: Status };
export type RunEvent = Change & { cursor: number; runId: string; at: number };
