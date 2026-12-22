import type { Workflow, Step, Interaction } from './graph.ts';

export type Address = { runId: string; nodeId: string; attemptId: string; workerId: 'local' };
export type Input = Pick<Step, 'outputs' | 'capabilities' | 'agent'> & {
  task: string;
  attachments?: Workflow['attachments'];
  role: string;
  instructions: string;
  expectedOutput?: string;
  upstream: { nodeId: string; attemptId: string; text: string; kind?: Interaction }[];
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

// Decode only documented fields. Bad frames cannot advance the replay cursor.
export function decodeReport(value: unknown): Report | undefined {
  if (!value || typeof value !== 'object') return;
  const { runId, nodeId, attemptId, workerId, eventId, seq, type, text, code } = value as Record<
    string,
    unknown
  >;
  if (
    typeof runId !== 'string' ||
    typeof nodeId !== 'string' ||
    typeof attemptId !== 'string' ||
    workerId !== 'local' ||
    typeof eventId !== 'string' ||
    !eventId.trim() ||
    typeof seq !== 'number' ||
    !Number.isSafeInteger(seq) ||
    seq < 1
  )
    return;
  const envelope = { runId, nodeId, attemptId, workerId, eventId, seq } as const;
  switch (type) {
    case 'started':
    case 'stopped':
      return { ...envelope, type };
    case 'progress':
    case 'succeeded':
      if (typeof text === 'string') return { ...envelope, type, text };
      return;
    case 'failed':
      if (typeof code === 'string' && code.trim()) return { ...envelope, type, code };
      return;
  }
}
