import { compile, type Plan, type Workflow } from './graph.ts';
import { projectOutput, validOutput } from './output.ts';
import { decodeReport } from './contracts.ts';
import type {
  Address,
  Attempt,
  Change,
  Command,
  Execute,
  NodeRun,
  Run,
  RunEvent,
  Status,
} from './contracts.ts';

type RecordState = { run: Run; plan: Plan; nodes: Map<string, NodeRun>; events: RunEvent[] };
type Slot = {
  state: RecordState;
  node: NodeRun;
  attempt: Attempt;
  seen: Set<string>;
  gapUntil: number;
};
const terminal = (status: Status) => ['succeeded', 'failed', 'cancelled'].includes(status);
function address({ runId, nodeId, attemptId, workerId }: Address) {
  return { runId, nodeId, attemptId, workerId, protocolVersion: 1 as const };
}

// One synchronous writer. The host drains commands after each transition, never during it.
export class Coordinator {
  private readonly limit: number;
  private readonly now: () => number;
  private readonly records = new Map<string, RecordState>();
  private readonly receipts = new Map<string, { payload: string; runId: string }>();
  private readonly active = new Map<string, Slot>();
  private ready: { state: RecordState; nodeId: string }[] = [];
  private readonly outbox: Command[] = [];
  private readonly listeners = new Set<(event: RunEvent) => void>();
  private online = true;
  private serial = 0;
  constructor(limit = 2, now: () => number = Date.now) {
    if (!Number.isSafeInteger(limit) || limit < 1) throw new Error('invalid concurrency');
    this.limit = limit;
    this.now = now;
  }
  private record(id: string) {
    const state = this.records.get(id);
    if (!state) throw new Error(`unknown run ${id}`);
    return state;
  }
  getRun(id: string) {
    return structuredClone(this.record(id).run);
  }
  listRuns() {
    return [...this.records.keys()].map((id) => this.getRun(id));
  }
  eventsAfter(id: string, cursor = 0) {
    const { events } = this.record(id);
    if (!Number.isSafeInteger(cursor) || cursor < 0 || cursor > events.length)
      throw new Error('invalid cursor');
    return structuredClone(events.slice(cursor));
  }
  subscribe(listener: (event: RunEvent) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  private log(state: RecordState, change: Change) {
    const { run } = state;
    const event = { ...change, at: this.now(), runId: run.runId, cursor: ++run.cursor };
    state.events.push(event);
    for (const listener of this.listeners)
      queueMicrotask(() => {
        if (this.listeners.has(listener)) listener(structuredClone(event));
      });
  }
  drain(): Command[] {
    return this.online ? structuredClone(this.outbox.splice(0)) : [];
  }
  private once(commandId: string, body: unknown, apply: () => string) {
    if (!commandId.trim()) throw new Error('empty commandId');
    const payload = JSON.stringify(body);
    const old = this.receipts.get(commandId);
    if (old) {
      if (old.payload !== payload) throw new Error('commandId conflict');
      return old.runId;
    }
    const runId = apply();
    this.receipts.set(commandId, { payload, runId });
    return runId;
  }
  startRun(commandId: string, workflow: Workflow, confirmDisconnected = false) {
    return this.once(commandId, ['start', workflow, confirmDisconnected], () => {
      const snapshot = structuredClone(workflow);
      const plan = compile(snapshot, confirmDisconnected);
      const nodes: NodeRun[] = snapshot.nodes.map(({ id }) => ({
        nodeId: id,
        status: 'waiting',
        attempts: [],
      }));
      const runId = `run-${this.records.size + 1}`;
      const run: Run = {
        runId,
        workflow: snapshot,
        nodes,
        cursor: 0,
        status: 'running',
        createdAt: this.now(),
      };
      const state: RecordState = {
        run,
        plan,
        nodes: new Map(nodes.map((n) => [n.nodeId, n])),
        events: [],
      };
      this.records.set(runId, state);
      this.log(state, { type: 'submitted' });
      this.refresh(state);
      return runId;
    });
  }
  retryNode(commandId: string, runId: string, nodeId: string) {
    return this.once(commandId, ['retry', runId, nodeId], () => {
      const state = this.record(runId);
      const node = state.nodes.get(nodeId);
      if (node?.status !== 'failed' || ['cancelled', 'cancelling'].includes(state.run.status))
        throw new Error('not retryable');
      node.status = 'waiting';
      this.log(state, { type: 'retry', nodeId });
      this.refresh(state);
      return runId;
    });
  }
  cancelRun(commandId: string, runId: string) {
    return this.once(commandId, ['cancel', runId], () => {
      const state = this.record(runId);
      const { run } = state;
      if (terminal(run.status) || run.status === 'cancelling') return runId;
      this.log(state, { type: 'cancelRequested' });
      this.status(state, 'cancelling');
      this.ready = this.ready.filter((entry) => entry.state !== state);
      for (const node of run.nodes) {
        if (node.status === 'running' || node.status === 'uncertain') {
          const attempt = node.attempts.at(-1)!;
          // Commands still in this queue have never crossed the worker boundary.
          const pending = this.outbox.indexOf(attempt.command);
          if (pending >= 0) {
            this.outbox.splice(pending, 1);
            this.active.delete(attempt.command.attemptId);
            attempt.endedAt = this.now();
            node.status = attempt.status = 'cancelled';
            continue;
          }
          node.status = attempt.status = 'cancelling';
          if (this.online) this.requestCancel(attempt.command);
        } else if (node.status !== 'succeeded' && node.status !== 'failed')
          node.status = 'cancelled';
      }
      this.refresh(state);
      return runId;
    });
  }
  private requestCancel(c: Execute) {
    this.outbox.push({ ...address(c), type: 'cancel', commandId: `cancel-${c.attemptId}` });
  }
  private status(state: RecordState, status: Status) {
    const { run } = state;
    if (run.status === status) return;
    run.status = status;
    if (terminal(status)) run.endedAt = this.now();
    else delete run.endedAt;
    this.log(state, { type: 'status', status });
  }
  // A topological sweep also unblocks all affected descendants after a retry.
  private refresh(state: RecordState) {
    const { run, nodes, plan } = state;
    if (run.status === 'cancelling') {
      if (!run.nodes.some((n) => n.status === 'cancelling')) this.status(state, 'cancelled');
    } else {
      const batch: string[] = [];
      for (const id of plan.order) {
        const node = nodes.get(id)!;
        if (node.status !== 'waiting' && node.status !== 'blocked') continue;
        const parents = plan.parents.get(id)!.map((p) => nodes.get(p)!.status);
        const status = parents.some((s) => s === 'failed' || s === 'blocked')
          ? 'blocked'
          : parents.every((s) => s === 'succeeded')
            ? 'ready'
            : 'waiting';
        if (status === node.status) continue;
        node.status = status;
        if (status === 'ready') batch.push(id);
        this.log(state, { type: status, nodeId: id });
      }
      for (const nodeId of batch.sort()) this.ready.push({ state, nodeId });
      const statuses = new Set(run.nodes.map((n) => n.status));
      if (statuses.has('uncertain')) this.status(state, 'uncertain');
      else if (statuses.has('running') || statuses.has('ready')) this.status(state, 'running');
      else this.status(state, statuses.has('failed') ? 'failed' : 'succeeded');
    }
    this.dispatch();
  }
  private dispatch() {
    while (this.online && this.ready.length && this.active.size < this.limit) {
      const { state, nodeId } = this.ready.shift()!;
      const { run, plan, nodes } = state;
      const node = nodes.get(nodeId)!;
      const step = plan.steps.get(nodeId)!;
      const upstream = run.workflow.edges
        .filter((link) => link.to === nodeId && link.kind !== 'sequence')
        .map((link) => {
          const parent = link.from;
          const source = nodes.get(parent)!.attempts.at(-1)!;
          if (source.result?.type !== 'succeeded') throw new Error('uncommitted dependency');
          return {
            nodeId: parent,
            attemptId: source.command.attemptId,
            ...(link.kind ? { kind: link.kind } : {}),
            text: projectOutput(source.result.text, plan.steps.get(parent)!, link),
          };
        });
      const attemptId = `attempt-${++this.serial}`;
      const command: Execute = {
        type: 'execute',
        protocolVersion: 1,
        workerId: 'local',
        commandId: `execute-${attemptId}`,
        attemptId,
        runId: run.runId,
        nodeId,
        workspaceRef: attemptId,
        policy: { mode: 'read-only', timeoutMs: 300000 },
        input: {
          task: step.originalInput === false ? '' : run.workflow.task,
          ...(step.originalInput !== false && run.workflow.attachments?.length
            ? { attachments: run.workflow.attachments }
            : {}),
          role: step.role,
          instructions: step.instructions,
          ...(step.expectedOutput !== undefined ? { expectedOutput: step.expectedOutput } : {}),
          ...(step.outputs?.length ? { outputs: step.outputs } : {}),
          ...(step.capabilities?.length ? { capabilities: step.capabilities } : {}),
          ...(step.agent ? { agent: step.agent } : {}),
          upstream,
        },
      };
      const attempt: Attempt = { command, seq: 0, status: 'running', dispatchedAt: this.now() };
      node.status = 'running';
      node.attempts.push(attempt);
      this.active.set(attemptId, { state, node, attempt, seen: new Set(), gapUntil: 0 });
      this.log(state, { type: 'dispatched', nodeId, attemptId });
      this.outbox.push(command);
    }
  }

  private inspect(slot: Slot) {
    const { attempt } = slot;
    this.outbox.push({
      ...address(attempt.command),
      type: 'inspect',
      commandId: `inspect-${++this.serial}`,
      afterSeq: attempt.seq,
    });
  }
  private uncertain(slot: Slot) {
    const { node, state, attempt } = slot;
    if (node.status !== 'running') return;
    node.status = attempt.status = 'uncertain';
    this.log(state, {
      type: 'uncertain',
      nodeId: node.nodeId,
      attemptId: attempt.command.attemptId,
    });
    this.status(state, 'uncertain');
  }
  setConnected(online: boolean) {
    if (this.online === online) return;
    this.online = online;
    for (const slot of this.active.values()) {
      if (!online) {
        this.uncertain(slot);
        continue;
      }
      this.inspect(slot);
      if (slot.node.status === 'cancelling') this.requestCancel(slot.attempt.command);
    }
    this.dispatch();
  }
  receive(frame: unknown) {
    const message = decodeReport(frame);
    if (!message) return;
    const slot = this.active.get(message.attemptId);
    if (!slot || !this.online) return;
    const { attempt, node, state, seen } = slot;
    const { command } = attempt;
    if (
      command.runId !== message.runId ||
      command.nodeId !== message.nodeId ||
      command.workerId !== message.workerId ||
      seen.has(message.eventId) ||
      message.seq <= attempt.seq
    )
      return;
    if (message.seq > attempt.seq + 1) {
      if (message.seq > slot.gapUntil) {
        slot.gapUntil = message.seq;
        this.uncertain(slot);
        this.inspect(slot);
      }
      return;
    }
    let report = message;
    if (message.type === 'succeeded' && !validOutput(message.text, command.input.outputs)) {
      const { text, ...frame } = message;
      report = { ...frame, type: 'failed', code: text.trim() ? 'invalid-output' : 'empty-output' };
    }
    seen.add(report.eventId);
    attempt.seq = report.seq;
    this.log(state, { type: 'report', report });
    if (node.status === 'uncertain' && attempt.seq >= slot.gapUntil) {
      node.status = attempt.status = 'running';
      this.refresh(state);
    }
    if (report.type === 'started') attempt.startedAt ??= this.now();
    // A result is provisional until the worker confirms release of its resources.
    if (node.status !== 'cancelling' && !attempt.result) {
      if (report.type === 'succeeded') attempt.result = { type: 'succeeded', text: report.text };
      if (report.type === 'failed') attempt.result = { type: 'failed', code: report.code };
    }
    if (report.type !== 'stopped') return;
    this.active.delete(message.attemptId);
    attempt.endedAt = this.now();
    if (node.status === 'cancelling') {
      node.status = attempt.status = 'cancelled';
      delete attempt.result;
    } else {
      attempt.result ??= { type: 'failed', code: 'stopped-without-result' };
      node.status = attempt.status = attempt.result.type;
    }
    this.refresh(state);
  }
}
