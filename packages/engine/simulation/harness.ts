import {
  Coordinator,
  type Command,
  type Execute,
  type Report,
  type Signal,
  type Workflow,
} from '../src/index.ts';
export function review(task = 'review'): Workflow {
  return {
    task,
    nodes: ['A', 'B', 'C', 'D'].map((id) => ({ id, role: id, instructions: `Review as ${id}` })),
    edges: [
      { from: 'A', to: 'B' },
      { from: 'A', to: 'C' },
      { from: 'B', to: 'D' },
      { from: 'C', to: 'D' },
    ],
  };
}

class Clock {
  now = 0;
  private jobs: { at: number; run: () => void }[] = [];
  after(ms: number, run: () => void) {
    this.jobs.push({ at: this.now + ms, run });
    this.jobs.sort((a, b) => a.at - b.at);
  }
  advance(to: number) {
    if (to < this.now) throw new Error('clock cannot go back');
    let remaining = 10000;
    while (this.jobs.length && this.jobs[0]!.at <= to) {
      if (--remaining === 0) throw new Error('simulation did not settle');
      const job = this.jobs.shift()!;
      this.now = job.at;
      job.run();
    }
    if (Number.isFinite(to)) this.now = to;
  }
}

type Options = {
  transport?: 'direct' | 'json';
  limit?: number;
  swap?: boolean;
  failFirstC?: boolean;
  delayMs?: number;
  duplicate?: boolean;
  dropFirstResult?: boolean;
};
type Job = { command: Execute; history: Report[]; stopped: boolean };

// Test host only. The worker continues recording reports while the link is down.
export class Simulation {
  readonly engine: Coordinator;
  readonly calls: (Execute & { at: number })[] = [];
  readonly commands: Command[] = [];
  peak = 0;
  private readonly options: Options;
  private readonly clock = new Clock();
  private readonly jobs = new Map<string, Job>();
  private connected = true;
  private dropped = false;
  constructor(options: Options = {}) {
    this.options = options;
    this.engine = new Coordinator(options.limit, () => this.clock.now);
  }
  until(ms: number) {
    this.flush();
    this.clock.advance(ms);
  }
  finish() {
    this.until(Infinity);
  }
  connect(online: boolean) {
    this.connected = online;
    this.engine.setConnected(online);
    this.flush();
  }
  private flush() {
    for (const command of this.engine.drain()) this.send(command, (c) => this.handle(c));
  }
  private send<T extends Command | Report>(message: T, deliver: (value: T) => void) {
    if (!this.connected) return;
    const { transport, delayMs = 0, duplicate } = this.options;
    if (transport !== 'json') {
      deliver(message);
      return;
    }
    const frame = JSON.stringify(message);
    for (let n = 0; n < (duplicate ? 2 : 1); n++)
      this.clock.after(delayMs + n, () => {
        if (this.connected) deliver(JSON.parse(frame));
      });
  }
  private deliver(report: Report) {
    this.send(report, (r) => {
      this.engine.receive(r);
      this.flush();
    });
  }
  private emit(job: Job, signal: Signal) {
    const { runId, nodeId, workerId, attemptId } = job.command;
    const seq = job.history.length + 1;
    const report = {
      runId,
      nodeId,
      workerId,
      attemptId,
      seq,
      eventId: `${attemptId}/${seq}`,
      ...signal,
    };
    job.history.push(report);
    if (signal.type === 'stopped') job.stopped = true;
    if (signal.type === 'succeeded' && this.options.dropFirstResult && !this.dropped) {
      this.dropped = true;
      return;
    }
    this.deliver(report);
  }
  private handle(command: Command) {
    this.commands.push(command);
    const current = this.jobs.get(command.attemptId);
    if (command.type === 'inspect') {
      if (!current) return;
      for (const r of current.history.slice(command.afterSeq)) this.deliver(r);
      if (!current.stopped && command.afterSeq === current.history.length)
        this.emit(current, { type: 'progress', text: 'running' });
      return;
    }
    if (command.type === 'cancel') {
      if (current && !current.stopped) this.emit(current, { type: 'stopped' });
      return;
    }
    if (current) return; // Execute is idempotent by attempt, including after completion.
    const job: Job = { command, history: [], stopped: false };
    this.jobs.set(command.attemptId, job);
    this.calls.push({ ...command, at: this.clock.now });
    this.peak = Math.max(this.peak, [...this.jobs.values()].filter((j) => !j.stopped).length);
    this.emit(job, { type: 'started' });
    const duration: Record<string, number> = {
      A: 4000,
      B: this.options.swap ? 12000 : 8000,
      C: this.options.swap ? 8000 : 12000,
      D: 5000,
    };
    const fail =
      this.options.failFirstC &&
      command.nodeId === 'C' &&
      this.calls.filter((c) => c.runId === command.runId && c.nodeId === 'C').length === 1;
    this.clock.after(duration[command.nodeId] ?? 1000, () => {
      if (job.stopped) return;
      this.emit(
        job,
        fail
          ? { type: 'failed', code: 'simulated' }
          : { type: 'succeeded', text: `${command.input.task}/${command.nodeId}` },
      );
      this.emit(job, { type: 'stopped' });
    });
  }
}
