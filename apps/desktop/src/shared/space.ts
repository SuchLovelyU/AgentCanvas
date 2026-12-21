import { z } from 'zod';
import { example, type Pipeline, type Role } from './model.ts';
const id = z.string().regex(/^[a-zA-Z0-9-]{1,80}$/);
const role = z.object({
  role: z.string(),
  summary: z.string(),
  instructions: z.string(),
  expectedOutput: z.string().optional(),
  icon: z.int(),
});
const point = z.object({ x: z.number(), y: z.number() });
export const pipeline = z
  .object({
    id,
    name: z.string(),
    task: z.string(),
    nodes: z.array(role.extend({ id })),
    positions: z.record(id, point),
    edges: z.array(z.object({ from: id, to: id })),
    selection: z.array(id).optional(),
    view: point.extend({ zoom: z.number().positive() }).optional(),
  })
  .refine((p) => p.nodes.every((n) => Object.hasOwn(p.positions, n.id)));
const tab = z.object({ key: z.string(), owner: id, node: id, draft: role.optional() });
export const workspace = z
  .object({
    version: z.literal(1),
    flows: z.array(pipeline).min(1),
    current: id,
    library: z.array(role.extend({ id })),
    tabs: z.array(tab),
    active: z.string(),
    collapsed: z.array(id),
    hidden: z.boolean(),
    sidebarWidth: z.number().min(180).max(480).optional(),
  })
  .refine((s) => s.flows.some((p) => p.id === s.current) && s.tabs.every((t) => find(s, t)));
export type Space = z.infer<typeof workspace>;
export type Tab = z.infer<typeof tab>;
export type Change = (fn: (s: Space) => void) => void;
export function initial(): Space {
  return {
    version: 1,
    flows: [example()],
    current: 'review',
    library: [],
    tabs: [],
    active: '',
    collapsed: [],
    hidden: false,
  };
}
export function config({ role, summary, instructions, expectedOutput, icon }: Role): Role {
  return { role, summary, instructions, expectedOutput, icon };
}
export function find(s: { flows: Pipeline[]; library: (Role & { id: string })[] }, t: Tab) {
  return (t.owner === 'library' ? s.library : s.flows.find((p) => p.id === t.owner)?.nodes)?.find(
    (n) => n.id === t.node,
  );
}
export function focus(s: Space, owner: string, node: string) {
  const key = owner + ':' + node;
  if (!s.tabs.some((t) => t.key === key)) s.tabs.push({ key, owner, node });
  s.active = key;
}
export function save(s: Space, key: string) {
  const t = s.tabs.find((t) => t.key === key);
  if (t?.draft) {
    Object.assign(find(s, t)!, config(t.draft));
    delete t.draft;
  }
}
export function dismiss(s: Space, key: string) {
  s.tabs = s.tabs.filter((t) => t.key !== key);
  if (s.active === key) s.active = '';
}
