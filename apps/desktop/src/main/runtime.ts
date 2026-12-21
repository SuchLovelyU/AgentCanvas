import { Coordinator } from '@agentcanvas/engine';
import { z } from 'zod';
import { pipeline } from '../shared/space.ts';
import { workflow } from '../shared/graph.ts';
import type { RecordView } from '../shared/records.ts';
import { MockWorker } from './worker.ts';
const command = z.uuid();
const id = z.uuid();
const request = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('start'),
    command,
    flow: pipeline,
    confirmed: z.boolean(),
    fail: z.string().optional(),
  }),
  z.object({ type: z.literal('cancel'), command, id }),
  z.object({ type: z.literal('retry'), command, id, node: z.string() }),
]);
export type Archive = {
  contains?: (id: string) => boolean;
  list: () => RecordView[];
  put: (record: RecordView) => void;
};
export class Runtime {
  private engine = new Coordinator(2);
  private worker = new MockWorker();
  private current = new Map<string, RecordView>();
  private byRun = new Map<string, string>();
  private failures = new Map<string, string>();
  private archive: Archive;
  private publish: (data: RecordView) => void;
  constructor(archive: Archive, publish: (data: RecordView) => void) {
    this.archive = archive;
    this.publish = publish;
    this.engine.subscribe((e) => {
      const key = this.byRun.get(e.runId);
      if (!key) return;
      const item = this.current.get(key)!;
      if (e.cursor <= item.run.cursor) return;
      this.sync(item);
    });
  }
  private sync(item: RecordView, required = false) {
    const id = item.run.runId;
    item.run = this.engine.getRun(id);
    item.events = this.engine.eventsAfter(id);
    try {
      delete item.saveError;
      this.archive.put(item);
    } catch {
      if (required) throw new Error('无法保存工作记录');
      item.saveError = true;
    }
    this.publish(structuredClone(item));
  }
  list() {
    return [
      ...this.current.values(),
      ...this.archive
        .list()
        .filter((r) => !this.current.has(r.id))
        .map((r) => ({ ...r, archived: true })),
    ].sort((a, b) => b.run.createdAt - a.run.createdAt);
  }
  active() {
    return [...this.current.values()].filter((r) => !this.engine.getRun(r.run.runId).endedAt);
  }
  control(value: unknown) {
    const req = request.parse(value);
    if (req.type === 'start') {
      const { flow, command } = req;
      if (!this.current.has(command) && this.archive.contains?.(command))
        throw new Error('工作记录已归档');
      const runId = this.engine.startRun(command, workflow(flow), req.confirmed);
      if (this.byRun.has(runId)) return this.byRun.get(runId)!;
      const item: RecordView = { id: command, flow, run: this.engine.getRun(runId), events: [] };
      // drain() is the dispatch boundary. Failed writes withdraw still-queued commands.
      try {
        this.sync(item, true);
      } catch (error) {
        this.engine.cancelRun(crypto.randomUUID(), runId);
        throw error;
      }
      this.current.set(command, item);
      this.byRun.set(runId, command);
      if (req.fail) this.failures.set(runId, req.fail);
      this.pump();
      return command;
    }
    const target = this.current.get(req.id);
    if (!target) throw new Error('记录已归档');
    if (req.type === 'retry') this.engine.retryNode(req.command, target.run.runId, req.node);
    else this.engine.cancelRun(req.command, target.run.runId);
    this.sync(target);
    this.pump();
    return target.id;
  }
  private pump() {
    for (const cmd of this.engine.drain()) {
      if (cmd.type === 'cancel') this.worker.cancel(cmd.attemptId);
      if (cmd.type === 'execute') {
        const fail = this.failures.get(cmd.runId) === cmd.nodeId;
        if (fail) this.failures.delete(cmd.runId);
        this.worker.execute(cmd, fail, (report) => {
          this.engine.receive(report);
          if (report.type === 'stopped') this.pump();
        });
      }
    }
  }
}
