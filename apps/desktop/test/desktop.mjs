import { _electron } from 'playwright-core';
import executablePath from 'electron';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const profile = mkdtempSync(join(tmpdir(), 'agentcanvas-test-'));
const launch = () =>
  _electron.launch({ executablePath, args: ['.', `--user-data-dir=${profile}`], timeout: 15000 });
let app = await launch();
try {
  let p = await app.firstWindow();
  p.setDefaultTimeout(4000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const shot = async (name) => {
    await p.waitForTimeout(350);
    await p.screenshot({ path: `../../work/m2-${name}.png`, scale: 'css' });
  };
  const resize = async (w, h) => {
    await app.evaluate(
      ({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setContentSize(w, h),
      [w, h],
    );
    await p.waitForTimeout(250);
    console.log(await p.evaluate(() => [innerWidth, innerHeight]));
  };
  await p.getByText('本地模拟', { exact: true }).first().waitFor();
  assert.deepEqual(
    await p.evaluate(() => [typeof require, typeof process, typeof window.studio.send]),
    ['undefined', 'undefined', 'undefined'],
  );
  await p.locator('.card').nth(3).waitFor();
  await resize(1366, 768);
  await shot('template');
  await resize(1920, 1080);
  await shot('wide');
  await p.getByTitle('切换侧栏').click();
  assert.equal(await p.locator('aside').count(), 0);
  await p.getByTitle('切换侧栏').click();
  await resize(1366, 768);
  const card = (id) => p.locator(`.react-flow__node[data-id="${id}"]`);
  const btn = (name) => p.getByRole('button', { name, exact: true });
  const drag = async (a, b) => {
    await p.mouse.move(a.x, a.y);
    await p.mouse.down();
    await p.mouse.move(b.x, b.y, { steps: 15 });
    await p.mouse.up();
    await p.waitForTimeout(120);
  };
  const center = async (loc) => {
    const r = await loc.boundingBox();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  };
  const clickEdge = async (index) => {
    const pt = await p
      .locator('.react-flow__edge-path')
      .nth(index)
      .evaluate((path) => {
        const point = path
          .getPointAtLength(path.getTotalLength() / 2)
          .matrixTransform(path.getScreenCTM());
        return { x: point.x, y: point.y };
      });
    await p.mouse.click(pt.x, pt.y);
  };
  const divider = () => p.getByRole('separator', { name: '调整侧栏宽度' });
  const resizeSidebar = async (width) => {
    const start = await center(divider());
    await drag(start, { x: width, y: start.y });
    assert.equal((await p.locator('aside').boundingBox()).width, width);
  };
  await resizeSidebar(327);
  await divider().dblclick();
  await p.waitForTimeout(300);
  assert.equal((await p.locator('aside').boundingBox()).width, 244);
  const pane = p.locator('.react-flow__pane');
  for (const element of [pane, card('D')])
    assert.equal(await element.evaluate((el) => getComputedStyle(el).cursor), 'default');
  const gestureCheck = async () => {
    const before = await card('C').boundingBox();
    await p.mouse.move(550, 220);
    await p.mouse.wheel(42, 64);
    await p.waitForTimeout(270);
    const after = await card('C').boundingBox();
    assert.ok(Math.abs(before.x - after.x - 42) < 1 && Math.abs(before.y - after.y - 64) < 1);
    assert.ok(Math.abs(after.width - before.width) < 0.1);
    await p.keyboard.down('Control');
    await p.mouse.wheel(0, -60);
    await p.keyboard.up('Control');
    await p.waitForTimeout(270);
    assert.ok((await card('C').boundingBox()).width > before.width);
    await p.getByTitle('适应画布').click();
    await p.waitForTimeout(300);
  };
  await gestureCheck();
  const weights = () =>
    card('D')
      .locator('b,p,.foot')
      .evaluateAll((els) => els.map((el) => getComputedStyle(el).fontWeight));
  const base = await weights();
  await card('D').click();
  assert.deepEqual(await weights(), base);
  await p.locator('.popup').waitFor();
  await shot('overview');
  assert.ok((await p.locator('.popup').boundingBox()).x < (await card('D').boundingBox()).x);
  await p.keyboard.press('Escape');
  assert.equal(await p.locator('.popup').count(), 0);
  const wire = async (a, b) =>
    drag(await center(a.locator('.source')), await center(b.locator('.target')));
  await wire(card('D'), card('A'));
  await p.getByText(/循环依赖/).waitFor();
  await p.mouse.click(300, 155, { button: 'right' });
  await p.locator('.popup button').click();
  const extra = p.locator('.react-flow__node').last();
  await p.locator('.card').nth(4).waitFor();
  const pos = await center(extra);
  await drag(pos, { x: pos.x + 120, y: pos.y + 40 });
  assert.ok((await center(extra)).x > pos.x + 100);
  await wire(extra, card('B'));
  await p.locator('.react-flow__edge').nth(4).waitFor();
  await clickEdge(4);
  await btn('断开连接').click();
  assert.equal(await p.locator('.react-flow__edge').count(), 4);
  await extra.click({ button: 'right' });
  await btn('复制节点').click();
  await p.locator('.card').nth(5).waitFor();
  await p.keyboard.press('Delete');
  await p.waitForTimeout(120);
  assert.equal(await p.locator('.card').count(), 5);
  await extra.click();
  await p.keyboard.press('Delete');
  await p.waitForTimeout(120);
  assert.equal(await p.locator('.card').count(), 4);
  await p.getByTitle('框选').click();
  await drag({ x: 260, y: 130 }, { x: 940, y: 575 });
  assert.ok((await p.locator('.chosen').count()) >= 2);
  await p.getByTitle('平移').click();
  await p.mouse.click(257, 125);
  await p.getByTitle('适应画布').click();
  await p.waitForTimeout(350);
  await card('C').dblclick();
  await p.getByLabel('角色名称').waitFor();
  await shot('editor');
  await p.getByLabel('角色指令').fill('未保存的指令');
  await p.locator('.tabs>button').click();
  await p.waitForTimeout(350);
  await card('C').click();
  await p.keyboard.press('Enter');
  assert.equal(await p.locator('.dirty').count(), 1);
  await p.getByTitle('关闭标签').click();
  await btn('取消').click();
  await resizeSidebar(308);
  await app.close();
  app = await launch();
  p = await app.firstWindow();
  p.setDefaultTimeout(4500);
  p.on('pageerror', (e) => errors.push(e.message));
  await resize(1366, 768);
  assert.equal((await p.locator('aside').boundingBox()).width, 308);
  await divider().dblclick();
  assert.equal(await p.getByLabel('角色指令').inputValue(), '未保存的指令');
  await p.getByTitle('关闭标签').click();
  await btn('放弃').click();
  await p.waitForTimeout(350);
  await card('C').dblclick({ delay: 90 });
  assert.notEqual(await p.getByLabel('角色指令').inputValue(), '未保存的指令');
  await p.getByLabel('用途摘要').fill('识别实现风险与依赖');
  await p.keyboard.press('Control+s');
  await btn('存入节点库').click();
  await btn('确定').click();
  await btn('添加到画布').click();
  await p.locator('.card').nth(4).waitFor();
  const firstId = await p.locator('.react-flow__node').last().getAttribute('data-id');
  await p.keyboard.press('Delete');
  await p.waitForTimeout(150);
  await btn('新建流水线').click();
  await p.locator('dialog input').fill('专项复核');
  await btn('确定').click();
  await btn('节点库').click();
  await btn('添加到画布').click();
  await p.locator('.card').waitFor();
  assert.notEqual(await p.locator('.react-flow__node').getAttribute('data-id'), firstId);
  await btn('节点库').click();
  await p.locator('.entry button').first().click();
  await p.getByLabel('角色名称').fill('独立模板');
  await p.keyboard.press('Control+s');
  await btn('节点库').click();
  await p.getByTitle('删除模板').click();
  await btn('删除').click();
  await btn('返回画布').click();
  await p.locator('.card').getByText('技术评审').waitFor();
  await p.locator('.tree .name').getByText('需求评审').click();
  await p.getByTitle('关闭标签').first().click();
  await card('D').waitFor();
  assert.equal(await p.locator('.card').count(), 4);
  const records = () => p.evaluate(() => window.studio.records());
  const completed = () => p.locator('.recordBar .complete').waitFor({ timeout: 10000 });
  await p.getByLabel('全局任务').fill('');
  await btn('模拟运行').click();
  await p.getByText('请输入全局任务').click();
  assert.equal((await records()).length, 0);
  await p.getByLabel('全局任务').fill('手机端远程取消任务');
  await btn('模拟运行').click();
  await p.locator('.card.running').nth(1).waitFor();
  assert.equal(await btn('回放').count(), 0);
  await shot('running');
  await completed();
  await shot('success');
  await gestureCheck();
  assert.equal(await p.locator('.timeline').count(), 0);
  await btn('回放').click();
  await p.getByTitle('播放', { exact: true }).click();
  await p.waitForTimeout(650);
  await p.getByTitle('暂停').click();
  assert.ok(Number(await p.getByLabel('回放进度').inputValue()) > 0);
  await p.getByLabel('回放进度').fill('10');
  await shot('replay');
  await p.keyboard.press('Escape');
  assert.equal(await p.locator('.card.succeeded').count(), 4);
  assert.equal((await records()).length, 1);
  const [first] = await records();
  const [a, b, c, d] = first.run.nodes.map((n) => n.attempts[0]);
  const overlap = Math.min(b.endedAt, c.endedAt) - Math.max(b.startedAt, c.startedAt);
  assert.ok(overlap > 0);
  assert.ok(d.startedAt >= Math.max(b.endedAt, c.endedAt));
  assert.deepEqual(
    d.command.input.upstream.map((u) => u.text),
    [b.result.text, c.result.text],
  );
  console.log('overlap', overlap, 'D after A start', d.startedAt - a.startedAt);
  await clickEdge(2);
  await p
    .locator('.transfer')
    .getByText(/交互评审（模拟输出）/)
    .waitFor();
  await p.keyboard.press('Escape');
  await card('D').dblclick({ delay: 80 });
  await p
    .locator('article')
    .getByText(/交互评审（模拟输出）/)
    .first()
    .waitFor();
  assert.equal(await p.locator('section textarea').count(), 0);
  await shot('detail');
  await p.getByTitle('关闭详情').click();
  await btn('文字复盘').click();
  await p.locator('.event').first().waitFor();
  assert.equal(await p.locator('.event').count(), first.events.length);
  await shot('report');
  await p.locator('.crumb').click();
  await p.getByLabel('全局任务').fill('批量导出报告');
  await p.getByLabel('模拟场景').selectOption('C');
  await btn('模拟运行').click();
  await btn('重试').waitFor({ timeout: 7000 });
  assert.equal(await btn('回放').count(), 0);
  await shot('failure');
  await btn('重试').click();
  await completed();
  const [second] = await records();
  assert.deepEqual(
    second.run.nodes.map((n) => n.attempts.length),
    [1, 1, 2, 1],
  );
  assert.equal(
    second.run.nodes[3].attempts[0].command.input.upstream[1].attemptId,
    second.run.nodes[2].attempts[1].command.attemptId,
  );
  await p.locator('.crumb').click();
  await p.getByLabel('全局任务').fill('取消演示');
  await btn('模拟运行').click();
  await btn('取消任务').click();
  await p.locator('.recordBar').getByText('已取消').waitFor();
  assert.equal(await btn('回放').count(), 0);
  const [third] = await records();
  assert.equal(third.run.nodes[3].attempts.length, 0);
  await p.locator('.log').last().click();
  await completed();
  await p.locator('.input').getByText('手机端远程取消任务').waitFor();
  await shot('history');
  await app.close();
  app = await launch();
  p = await app.firstWindow();
  p.setDefaultTimeout(5000);
  await completed();
  assert.deepEqual((await records()).at(-1).events, first.events);
  assert.equal(await p.locator('.log').count(), 3);
  await resize(1366, 768);
  await p.locator('.tree').filter({ hasText: '需求评审' }).getByTitle('重命名').click();
  await p.locator('dialog input').fill('协作评审');
  await btn('确定').click();
  assert.equal(await p.locator('.log').count(), 3);
  await p.locator('.name').getByText('协作评审').click();
  await btn('新建流水线').click();
  await p.locator('dialog input').fill('手工评审');
  await btn('确定').click();
  const cards = p.locator('.react-flow__node');
  for (const role of ['需求分析师', '交互评审', '技术评审', '汇总验收']) {
    await btn('添加节点').click();
    await p.waitForTimeout(300);
    await cards.last().dblclick({ delay: 70 });
    await p.getByLabel('角色名称').fill(role);
    await p.getByLabel('角色指令').fill('执行' + role);
    await p.keyboard.press('Control+s');
    await p.getByTitle('关闭标签').click();
  }
  await p.waitForTimeout(400);
  const [a1, b1, c1, d1] = [0, 1, 2, 3].map((i) => cards.nth(i));
  const startB = await center(b1);
  const startC = await center(c1);
  await drag(startB, { x: startB.x + 145, y: startB.y - 105 });
  await drag(startC, { x: startC.x - 145, y: startC.y + 105 });
  await wire(a1, b1);
  await wire(a1, c1);
  await wire(b1, d1);
  await wire(c1, d1);
  assert.equal(await p.locator('.react-flow__edge').count(), 4);
  await p.getByLabel('全局任务').fill('手工搭建验收');
  await btn('模拟运行').click();
  await completed();
  const handmade = (await records())[0];
  assert.deepEqual(
    handmade.run.nodes[3].attempts[0].command.input.upstream.map((u) => u.text.split('（')[0]),
    ['交互评审', '技术评审'],
  );
  await shot('manual');
  assert.deepEqual(errors, []);
} finally {
  await app.close();
}
