import { useEffect, useState } from 'react';
import { produce } from 'immer';
import { save, type Space, type Change } from '../shared/space';
import type { RecordView } from '../shared/records';
import type { Pipeline } from '../shared/model';
import { validate } from '../shared/graph';
import { RecordLink } from './Records';
import type { Ask } from './Workspace';
export function useRuns(s: Space, change: Change, ask: Ask) {
  const [items, set] = useState<RecordView[]>([]);
  const [busy, wait] = useState(false);
  const [message, notify] = useState('');
  const [fault, inject] = useState('');
  useEffect(() => {
    function merge(incoming: RecordView[]) {
      set((old) => {
        const all = new Map(old.map((r) => [r.id, r]));
        for (const item of incoming)
          if ((all.get(item.id)?.run.cursor ?? -1) <= item.run.cursor) all.set(item.id, item);
        return [...all.values()].sort((a, b) => b.run.createdAt - a.run.createdAt);
      });
    }
    const off = window.studio.subscribe((r) => merge([r]));
    window.studio.records().then(merge, () => notify('读取工作记录失败'));
    return off;
  }, []);
  const item = items.find((r) => s.active === r.id);
  const open = (owner: string, id: string) =>
    change((d) => {
      d.current = owner;
      d.active = id;
      d.collapsed = d.collapsed.filter((k) => k !== owner);
    });
  function links(p: Pipeline) {
    const list = items.filter((r) => r.flow.id === p.id);
    return list.length
      ? list.map((r) => (
          <RecordLink
            key={r.id}
            item={r}
            active={r.id === s.active}
            click={() => open(p.id, r.id)}
          />
        ))
      : null;
  }
  function submit() {
    const drafts = s.tabs.filter((t) => t.owner === s.current && t.draft);
    async function launch(space: Space, confirmed = false) {
      const flow = space.flows.find((p) => p.id === space.current)!;
      const problem = validate(flow);
      if (problem.startsWith('存在独立分支')) {
        if (!confirmed) return ask(problem, { 分别运行: () => launch(space, true) });
      } else if (problem) {
        notify(problem);
        return;
      }
      wait(true);
      notify('');
      try {
        await window.studio.save(space);
        const id = await window.studio.control({
          type: 'start',
          command: crypto.randomUUID(),
          flow,
          confirmed,
          fail: flow.nodes.some((n) => n.id === fault) ? fault : undefined,
        });
        open(flow.id, id);
        inject('');
      } catch {
        notify('提交失败，请检查工作区与记录目录的写入权限');
      } finally {
        wait(false);
      }
    }
    if (!drafts.length) return void launch(s);
    const commit = (d: Space) => {
      for (const t of drafts) save(d, t.key);
    };
    ask('有未保存的节点修改', {
      保存并运行: () => {
        const candidate = produce(s, commit);
        const issue = validate(candidate.flows.find((p) => p.id === s.current)!, true);
        if (issue) return notify(issue);
        change(commit);
        void launch(candidate);
      },
      按已保存版本运行: () => launch(s),
    });
  }
  return { links, items, open, item, busy, message, notify, submit, fault, inject };
}
