import { randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { review, type NodeId } from './coordinator.ts';
import { category, Fault } from './rpc.ts';
import { isolated, managed } from './worker.ts';
import { probeFiles, thread, turn } from './provider.ts';

const settings = {
  model: process.env.M0_MODEL ?? 'gpt-6.3-astra',
  effort: process.env.M0_EFFORT ?? 'low',
};
const task = '手机远程取消任务时，与自然完成同时发生，系统如何反馈？';
const start = performance.now();
const events: { node: string; event: string; ms: number }[] = [];
const results: Record<string, unknown> = {};
function log(node: string, event: string) {
  const ms = Math.round(performance.now() - start);
  events.push({ node, event, ms });
  console.log(ms, node, event);
}
async function probe() {
  return isolated((cwd) =>
    managed(cwd, async (client) => {
      await thread(client, cwd, '只读预检', settings);
      return probeFiles(client, cwd);
    }),
  );
}

const marker = () => randomBytes(4).toString('hex');
const memo = marker();
const tags = { A: `A-${marker()}`, B: `B-${marker()}`, C: `C-${marker()}` };
const ids = new Set<string>();
const answers = new Map<NodeId, string>();
let saved: string | undefined;
async function execute(node: string, cwd: string, role: string, input: string, resume?: string) {
  const result = await managed(cwd, async (client) => {
    const id = await thread(client, cwd, role, settings, resume, node === 'A');
    if (!resume && ids.has(id)) throw new Fault('duplicate-thread');
    ids.add(id);
    if (node === 'A') saved = id;
    log(node, resume ? 'resumed' : 'newThread');
    return turn(client, id, input, settings, (event) => log(node, event), node === 'cancel');
  });
  log(node, 'closed');
  const { answer, ...metrics } = result;
  results[node] = metrics;
  return answer;
}
async function live() {
  await isolated(async (aDir) => {
    await review(task, async (request) => {
      const { node, role, task, upstream } = request;
      for (const edge of upstream) {
        if (answers.get(edge.node) !== edge.text) throw new Fault('handoff');
      }
      const instruction =
        node === 'A'
          ? `本轮私有记号 ${memo}，记住但本轮禁止输出。输出以 ${tags.A} 开头。`
          : node === 'D'
            ? '开头按上游顺序逐字列出 B- 和 C- 开头的两个编号。'
            : `以 ${tags[node]} 开头，然后原样引用上游的 A- 编号。`;
      const input = `${instruction}用中文，正文不超过90字。\n${JSON.stringify({ task, upstream })}`;
      const run = (cwd: string) => execute(node, cwd, role, input);
      const text = await (node === 'A' ? run(aDir) : isolated(run));
      const required = node === 'D' ? [tags.B, tags.C] : [tags[node], tags.A];
      if (
        !required.every((tag) => text.includes(tag)) ||
        text.includes(memo) ||
        (node === 'B' && text.includes(tags.C)) ||
        (node === 'C' && text.includes(tags.B)) ||
        (node === 'D' && text.indexOf(tags.C) < text.indexOf(tags.B))
      )
        throw new Fault('marker');
      answers.set(node, text);
      log(node, 'verified');
      return text;
    });
    if (ids.size !== 4 || !saved) throw new Fault('isolation');
    const time = (node: string, event: string) =>
      events.find((e) => e.node === node && e.event === event)!.ms;
    const overlap =
      Math.min(time('B', 'completed'), time('C', 'completed')) -
      Math.max(time('B', 'started'), time('C', 'started'));
    if (
      overlap <= 0 ||
      time('D', 'started') < Math.max(time('B', 'verified'), time('C', 'verified'))
    )
      throw new Fault('timing');
    results.overlapMs = overlap;
    const recall = await execute(
      'resume',
      aDir,
      '',
      '只输出我上一轮提供的私有记号，不要输出其他文字。',
      saved,
    );
    if (recall !== memo) throw new Fault('recall');
    log('resume', 'verified');
  });
  await isolated((cwd) =>
    execute('cancel', cwd, '取消测试员。', '逐行写出数字1至200，每行一个数字。'),
  );
}

try {
  const mode = process.argv[2];
  if (!['probe', 'live'].includes(mode)) throw new Fault('mode');
  results.policy = await probe();
  console.log(results.policy);
  if (mode === 'live') await live();
} catch (error) {
  log('experiment', category(error));
  process.exitCode = 1;
} finally {
  if (process.argv[2] === 'live') {
    mkdirSync('runs', { recursive: true });
    const sample = { events, results, answers: Object.fromEntries(answers) };
    writeFileSync(`runs/${Date.now()}.json`, JSON.stringify(sample, null, 2) + '\n');
  }
}
