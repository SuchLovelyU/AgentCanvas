import { review, Simulation } from './harness.ts';

const scenarios = [
  ['串行', new Simulation({ limit: 1 })],
  ['并行 B 先完成', new Simulation()],
  ['并行 C 先完成', new Simulation({ swap: true })],
  ['仅重试 C', new Simulation({ failFirstC: true })],
  ['断连后补收', new Simulation({ transport: 'json', delayMs: 15, duplicate: true })],
  ['分支运行中取消', new Simulation({ transport: 'json', delayMs: 15 })],
] as const;
console.log('M1 模拟执行  时间单位为毫秒  未调用模型');
for (const [name, sim] of scenarios) {
  const engine = sim.engine;
  const id = engine.startRun('start', review());
  if (name === '断连后补收') {
    sim.until(6000);
    sim.connect(false);
    sim.until(18000);
    sim.connect(true);
  }
  if (name === '分支运行中取消') {
    sim.until(6000);
    engine.cancelRun('cancel', id);
  }
  sim.finish();
  if (name === '仅重试 C') {
    engine.retryNode('retry', id, 'C');
    sim.finish();
  }
  const run = engine.getRun(id);
  const starts = sim.calls.map((c) => `${c.nodeId}@${c.at}`).join('  ');
  const inputs = sim.calls
    .find((c) => c.nodeId === 'D')
    ?.input.upstream.map((source) => source.nodeId);
  const states = engine
    .eventsAfter(id)
    .filter((e) => e.type === 'status')
    .map((e) => e.status);
  console.log(`\n${name}  用时 ${run.endedAt ?? '待核实'}  峰值 ${sim.peak}`);
  console.log(`  启动 ${starts}`);
  console.log(
    `  D 输入 ${inputs?.join('、') ?? '未启动'}  状态 ${['running', ...states].join(' → ')}`,
  );
}
