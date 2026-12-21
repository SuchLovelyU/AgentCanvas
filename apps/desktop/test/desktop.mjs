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
  await card('D').click();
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
  await app.close();
  app = await launch();
  p = await app.firstWindow();
  p.setDefaultTimeout(4500);
  p.on('pageerror', (e) => errors.push(e.message));
  await resize(1366, 768);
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
  assert.deepEqual(errors, []);
} finally {
  await app.close();
}
