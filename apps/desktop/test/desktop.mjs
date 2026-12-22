import { _electron } from 'playwright-core';
import executablePath from 'electron';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const profile = mkdtempSync(join(tmpdir(), 'agentcanvas-test-'));
const fixture = join(profile, 'test-codex');
mkdirSync(join(fixture, 'skills', 'design-review'), { recursive: true });
writeFileSync(join(fixture, 'skills', 'design-review', 'SKILL.md'), '# Design review');
writeFileSync(join(fixture, 'config.toml'), '[mcp_servers.design-tool]\ncommand="unused"');
const launch = () =>
  _electron.launch({
    executablePath,
    env: { ...process.env, CODEX_HOME: fixture },
    args: ['.', `--user-data-dir=${profile}`],
    timeout: 15000,
  });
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
  const inks = await p
    .locator('.card .avatar svg')
    .evaluateAll((icons) => icons.map((icon) => getComputedStyle(icon).stroke));
  assert.equal(inks.length, 4);
  assert.equal(new Set(inks).size, 1);

  await p.getByRole('button', { name: '本地计算机' }).click();
  await shot('machine');
  const [prefs] = await Promise.all([
    app.waitForEvent('window'),
    p.getByRole('menuitem', { name: '设置' }).click(),
  ]);
  prefs.setDefaultTimeout(12000);
  await prefs.getByLabel('侧栏宽度', { exact: true }).fill('270');
  assert.equal((await p.locator('aside').boundingBox()).width, 270);
  await prefs.getByText('恢复默认').click();
  await prefs.screenshot({ path: '../../work/preferences-general.png', scale: 'css' });
  await prefs.getByLabel('应用语言', { exact: true }).selectOption('en');
  await p.getByText('New pipeline', { exact: true }).waitFor();
  await prefs.getByLabel('App language', { exact: true }).selectOption('zh-CN');
  await prefs.getByRole('button', { name: 'Agent 配置' }).click();
  await prefs.getByTitle('Codex 设置').waitFor();
  await prefs.locator('.refreshAgents:enabled').waitFor();
  await prefs.screenshot({ path: '../../work/preferences-agents.png', scale: 'css' });
  await prefs.getByTitle('Codex 设置').click();
  await prefs.getByLabel('默认模型').fill('test-model');
  await prefs.getByLabel('思考强度').selectOption('high');

  await prefs.getByText('design-tool', { exact: true }).click();
  await prefs.screenshot({ path: '../../work/preferences-profile.png', scale: 'css' });
  await prefs.getByText('自定义 API Key').click();
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()
      .find((w) => w.webContents.getURL() === 'about:blank')
      .setContentSize(800, 510),
  );
  await prefs.waitForFunction(() => innerWidth <= 805);
  const saveButton = prefs.getByText('保存连接');
  assert.ok(await saveButton.evaluate((el) => el.getBoundingClientRect().bottom <= innerHeight));
  assert.ok(
    await prefs.locator('.profileLayout').evaluate((el) => el.scrollWidth <= el.clientWidth),
  );
  await prefs.screenshot({ path: '../../work/preferences-small.png', scale: 'css' });
  await prefs.getByText('使用本机登录', { exact: true }).click();
  await saveButton.click();
  await prefs.locator('dialog').waitFor({ state: 'detached' });
  await Promise.all([prefs.waitForEvent('close'), prefs.keyboard.down('Escape')]);
  await p.getByRole('button', { name: '本地计算机' }).click();
  await p.getByRole('menuitem', { name: '关于' }).click();
  await p.locator('dialog').getByText('本地模拟').waitFor();
  await p.keyboard.press('Escape');
  await p.getByRole('button', { name: '搜索' }).click();
  const search = p.getByRole('combobox');
  assert.equal(await search.evaluate((el) => getComputedStyle(el).borderRadius), '0px');
  const closed = await p.locator('dialog.search').boundingBox();
  assert.ok(closed.y < 120 && Math.abs(closed.x + closed.width / 2 - 683) < 2);
  await search.fill('找不到的流水线');
  await p.locator('.noHits').waitFor();
  await search.fill('');
  assert.equal(await p.locator('#hits').isVisible(), false);
  await search.fill('需求');
  await p.getByRole('option').click();
  await p.locator('dialog.search').waitFor({ state: 'detached' });
  await resize(1920, 1080);
  await shot('wide');
  await p.getByTitle('切换侧栏').click();
  assert.equal(await p.locator('aside').count(), 0);
  await p.getByTitle('切换侧栏').click();
  await resize(1366, 768);
  const card = (id) => p.locator(`.react-flow__node[data-id="${id}"]`);
  const btn = (name) => p.getByRole('button', { name, exact: true });
  const child = async (action) => {
    const [w] = await Promise.all([app.waitForEvent('window', { timeout: 5000 }), action()]);
    w.setDefaultTimeout(4000);
    w.on('pageerror', (e) => errors.push(e.message));
    await w.locator('.windowTitle').waitFor();
    assert.ok(await w.evaluate(() => innerWidth > innerHeight));
    return w;
  };
  const addWindow = () => child(() => btn('添加节点').click());
  const custom = async (w, name) => {
    await w.getByText('自定义节点').click();
    await w.getByLabel('名称', { exact: true }).fill(name);
    await w.getByLabel('提示词').fill('执行' + name);
    if (name === '需求分析师')
      await w.screenshot({ path: '../../work/m2-custom.png', scale: 'css' });
    await w.getByText('添加到画布').click();
  };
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
  assert.equal(await btn('模拟运行').count(), 0);
  const gestureCheck = async () => {
    const grid = p.locator('.react-flow__background pattern');
    const offset = await grid.getAttribute('y');
    const gap = await grid.getAttribute('width');
    const before = await card('C').boundingBox();
    await p.mouse.move(550, 220);
    await p.mouse.wheel(42, 64);
    await p.waitForTimeout(270);
    const after = await card('C').boundingBox();
    assert.notEqual(await grid.getAttribute('y'), offset);
    assert.ok(Math.abs(before.x - after.x - 42) < 1 && Math.abs(before.y - after.y - 64) < 1);
    assert.ok(Math.abs(after.width - before.width) < 0.1);
    await p.keyboard.down('Control');
    await p.mouse.wheel(0, -60);
    await p.keyboard.up('Control');
    await p.waitForTimeout(270);
    assert.ok((await card('C').boundingBox()).width > before.width);
    assert.ok(Number(await grid.getAttribute('width')) > Number(gap));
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
  assert.equal(await card('A').locator('.target').count(), 0);
  await wire(card('D'), card('B'));
  await p.getByText(/循环依赖/).waitFor();
  await p.mouse.click(300, 155, { button: 'right' });
  await custom(await child(() => p.locator('.popup button').click()), '临时节点');
  const extra = p.locator('.react-flow__node').last();
  await p.locator('.card').nth(4).waitFor();
  const pos = await center(extra);
  // Check intermediate frames too: a final position assertion misses flickering nodes.
  const trace = await extra.evaluateHandle((el) => {
    const frames = [];
    let id;
    function sample() {
      frames.push(el.isConnected && getComputedStyle(el).visibility === 'visible');
      id = requestAnimationFrame(sample);
    }
    sample();
    return () => {
      cancelAnimationFrame(id);
      return frames;
    };
  });
  await p.mouse.move(pos.x, pos.y);
  await p.mouse.down();
  await p.waitForTimeout(300);
  await p.mouse.move(pos.x + 60, pos.y + 20, { steps: 20 });
  await p.waitForTimeout(200);
  await p.mouse.move(pos.x + 120, pos.y + 40, { steps: 20 });
  await p.mouse.up();
  await p.waitForTimeout(120);
  const visible = await trace.evaluate((stop) => stop());
  await trace.dispose();
  assert.ok(visible.length > 10 && visible.every(Boolean), 'Node hidden during drag');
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
  let editor = await child(() => card('C').dblclick());
  await editor.getByLabel('名称', { exact: true }).waitFor();
  await editor.screenshot({ path: '../../work/m2-editor.png', scale: 'css' });
  await editor.getByLabel('提示词').fill('未保存的指令');
  await editor.close();
  await card('C').click();
  editor = await child(() => p.keyboard.press('Enter'));
  assert.equal(await editor.getByLabel('提示词').inputValue(), '未保存的指令');
  await editor.close();
  await resizeSidebar(308);
  await app.close();
  app = await launch();
  p = await app.firstWindow();
  p.setDefaultTimeout(4500);
  p.on('pageerror', (e) => errors.push(e.message));
  await resize(1366, 768);
  assert.equal((await p.locator('aside').boundingBox()).width, 308);
  await divider().dblclick();
  await p.waitForTimeout(350);
  editor = await child(() => card('C').dblclick({ delay: 90 }));
  assert.equal(await editor.getByLabel('提示词').inputValue(), '未保存的指令');
  await editor.getByText('放弃修改').click();
  await editor.getByText('放弃', { exact: true }).click();
  assert.notEqual(await editor.getByLabel('提示词').inputValue(), '未保存的指令');
  await editor.getByLabel('描述').fill('识别实现风险与依赖');
  await editor.keyboard.press('Control+s');
  await editor.getByText('存入节点库').click();
  await editor.getByText('确定').click();
  await editor.close();
  const library = await child(() => btn('节点库').click());
  await library.getByText('技术评审').waitFor();
  assert.equal(await library.getByText(/需求评审|添加到画布/).count(), 0);
  await library.screenshot({ path: '../../work/m2-library.png', scale: 'css' });
  const picker = await addWindow();
  await picker.screenshot({ path: '../../work/m2-picker.png', scale: 'css' });
  await picker.getByText('技术评审').click();
  await p.locator('.card').nth(4).waitFor();
  const firstId = await p.locator('.react-flow__node').last().getAttribute('data-id');
  await p.locator('.react-flow__node').last().focus();
  await p.keyboard.press('Delete');
  await p.locator('.card').nth(4).waitFor({ state: 'detached' });
  await btn('新建流水线').click();
  await shot('new-flow');
  await p.locator('dialog input').fill('专项复核');
  await btn('确定').click();
  const secondPicker = await addWindow();
  await p.locator('.tree .name').getByText('需求评审').click();
  await secondPicker.getByText('技术评审').click();
  assert.equal(await p.locator('.card').count(), 4);
  await p.locator('.tree .name').getByText('专项复核').click();
  await p.locator('.card').waitFor();
  assert.notEqual(await p.locator('.react-flow__node').getAttribute('data-id'), firstId);
  const template = await child(() => library.getByText('技术评审').click());
  await template.getByLabel('名称', { exact: true }).fill('独立模板');
  await template.keyboard.press('Control+s');
  await library.getByText('独立模板').waitFor();
  await template.close();
  await library.getByTitle('删除模板').click();
  await library.getByText('删除', { exact: true }).click();
  await library.close();
  await p.locator('.card').getByText('技术评审').waitFor();
  await p.locator('.tree .name').getByText('需求评审').click();
  await card('D').waitFor();
  assert.equal(await p.locator('.card').count(), 4);
  const records = () => p.evaluate(() => window.studio.records());
  const completed = () => p.locator('.recordBar .complete').waitFor({ timeout: 10000 });
  await p.getByLabel('全局任务').fill('');
  await p.getByTitle('提交模拟任务').click();
  await p.getByText('请输入全局任务').click();
  assert.equal((await records()).length, 0);
  await p.getByLabel('全局任务').fill('手机端远程取消任务');
  const [filePicker] = await Promise.all([p.waitForEvent('filechooser'), btn('添加附件').click()]);
  await filePicker.setFiles([
    { name: '界面截图.png', mimeType: 'image/png', buffer: await card('A').screenshot() },
    { name: '需求说明.md', mimeType: 'text/markdown', buffer: Buffer.from('sample') },
  ]);
  await p.getByTitle('需求说明.md', { exact: true }).waitFor();
  await p.waitForFunction(() => document.querySelector('.fileChip img')?.naturalWidth > 0);
  await p.locator('.composer textarea').evaluate((el) => {
    for (const event of ['paste', 'drop']) {
      const data = new DataTransfer();
      data.items.add(
        new File(['file'], event === 'paste' ? '示例.txt' : '操作录屏.mp4', {
          type: event === 'paste' ? 'text/plain' : 'video/mp4',
        }),
      );
      el.dispatchEvent(
        event === 'paste'
          ? new ClipboardEvent(event, { clipboardData: data, bubbles: true })
          : new DragEvent(event, { dataTransfer: data, bubbles: true }),
      );
    }
  });
  await p.getByTitle('移除 示例.txt').click();
  await p.getByTitle('操作录屏.mp4', { exact: true }).waitFor();
  await p
    .locator('.composer')
    .screenshot({ path: '../../work/attachment-composer.png', scale: 'css' });
  await p.getByTitle('界面截图.png', { exact: true }).click();
  await p.locator('.filePreview img').waitFor();
  await p.keyboard.press('Escape');

  await p.getByTitle('提交模拟任务').click();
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
  assert.equal(a.command.input.attachments.length, 3);
  for (const next of [b, c, d]) {
    assert.equal(next.command.input.task, '');
    assert.equal(next.command.input.attachments, undefined);
  }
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
  const detail = await child(() => card('D').dblclick({ delay: 80 }));
  await detail
    .locator('article')
    .getByText(/交互评审（模拟输出）/)
    .first()
    .waitFor();
  assert.equal(await p.locator('section textarea').count(), 0);
  await detail.screenshot({ path: '../../work/m2-detail.png', scale: 'css' });
  await detail.close();
  const taskTitle = p.locator('.taskTitle');
  const background = () => taskTitle.evaluate((el) => getComputedStyle(el).background);
  const normal = await background();
  await taskTitle.hover();
  assert.equal(await background(), normal);
  const slider = p.locator('.modeSlider');
  const startSlide = await slider.boundingBox();
  const motion = await slider.evaluateHandle((el) => {
    const positions = [];
    let id;
    const sample = () => {
      positions.push(el.getBoundingClientRect().left);
      id = requestAnimationFrame(sample);
    };
    sample();
    return () => {
      cancelAnimationFrame(id);
      return positions;
    };
  });
  await btn('文字复盘').click();
  await p.locator('.event').first().waitFor();
  assert.equal(await p.locator('.event').count(), first.events.length);
  await shot('report');
  const endSlide = await slider.boundingBox();
  const samples = await motion.evaluate((stop) => stop());
  await motion.dispose();
  assert.ok(Math.abs(endSlide.x - startSlide.x - startSlide.width) < 1);
  if (!(await p.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)))
    assert.ok(samples.some((x) => x > startSlide.x + 1 && x < endSlide.x - 1));
  await p.locator('.crumb').click();
  for (const name of ['界面截图.png', '需求说明.md', '操作录屏.mp4'])
    await p.getByTitle('移除 ' + name).click();
  await p.getByLabel('全局任务').fill('批量导出报告');
  await btn('模拟场景').click();
  await p.getByRole('menuitemradio', { name: '正常执行', checked: true }).waitFor();
  await shot('scenario');
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('Escape');
  await btn('模拟场景').click();
  await p.getByRole('menuitemradio', { name: '技术评审首次失败' }).click();
  assert.match(await btn('模拟场景').innerText(), /技术评审/);
  await p.getByTitle('提交模拟任务').click();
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
  await p.getByTitle('提交模拟任务').click();
  await btn('取消任务').click();
  await p.locator('.recordBar').getByText('已取消').waitFor();
  assert.equal(await btn('回放').count(), 0);
  const [third] = await records();
  assert.equal(third.run.nodes[3].attempts.length, 0);
  await p.keyboard.press('Control+k');
  await p.getByRole('combobox').fill('需求评审');
  await shot('search');
  const expanded = await p.locator('dialog.search').boundingBox();
  assert.ok(expanded.y === closed.y && expanded.height > closed.height);
  await p.getByRole('combobox').fill('手机端远程取消任务');
  await p.keyboard.press('Enter');
  await completed();
  await p.locator('.taskTitle').click();
  await p.locator('.input').getByText('手机端远程取消任务').waitFor();
  await p.keyboard.press('Escape');
  await shot('history');
  await app.close();
  app = await launch();
  p = await app.firstWindow();
  p.setDefaultTimeout(5000);
  await completed();
  assert.deepEqual((await records()).at(-1).events, first.events);
  await p.locator('.taskTitle').click();
  await p.waitForFunction(
    () => document.querySelector('#taskInput .fileChip img')?.naturalWidth > 0,
  );
  await p.keyboard.press('Escape');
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
    await custom(await addWindow(), role);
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
  await p.getByTitle('提交模拟任务').click();
  await completed();
  const handmade = (await records())[0];
  assert.deepEqual(
    handmade.run.nodes[3].attempts[0].command.input.upstream.map((u) => u.text.split('（')[0]),
    ['交互评审', '技术评审'],
  );
  await shot('manual');
  await p.locator('.crumb').click();
  await p.locator('.tree .name').getByText('协作评审').click();
  const catalog = await child(() => btn('Skill 与 MCP 库').click());
  await catalog.getByText('design-review', { exact: true }).waitFor();
  await catalog.getByText('design-tool', { exact: true }).waitFor();
  await catalog.close();
  const node = await child(() => card('A').dblclick());
  const option = node.locator('.accepts button').first();
  await option.hover();
  const colors = () =>
    option.evaluate((el) => [
      getComputedStyle(el).backgroundColor,
      getComputedStyle(el).borderColor,
    ]);
  const selected = await colors();
  await option.click();
  const inactive = await colors();
  await node.getByText('保存', { exact: true }).click();
  await card('A').locator('.target').waitFor();
  assert.equal(selected[0], inactive[0]);
  assert.notEqual(selected[1], inactive[1]);
  await node
    .locator('.accepts')
    .screenshot({ path: '../../work/attachment-options.png', scale: 'css' });
  await option.click();
  await node.getByText('保存', { exact: true }).click();
  await card('A').locator('.target').waitFor({ state: 'detached' });
  await node
    .locator('.accepts')
    .screenshot({ path: '../../work/input-interactions.png', scale: 'css' });
  await node.getByLabel('选择 Agent').click();
  await node.getByRole('option', { name: 'Codex' }).click();
  await node.getByLabel('选择 Agent').click();
  await node.getByRole('listbox').waitFor();
  await node.screenshot({ path: '../../work/agent-picker.png', scale: 'css' });
  await node.keyboard.press('ArrowDown');
  await node.getByRole('option', { name: 'Claude Code' }).evaluate((el) => {
    if (el !== el.ownerDocument.activeElement) throw Error('keyboard focus');
  });
  await node.keyboard.press('Escape');
  await node.locator('.tags').getByText('design-tool').waitFor();
  await node.getByRole('button', { name: 'Agent 设置' }).click();
  if (process.platform === 'win32') {
    await node.locator('dialog:modal').waitFor();
    const buttons = node.locator('.captionButtons button');
    assert.equal(await buttons.count(), 3);
    const bounds = await buttons.last().boundingBox();
    await node.mouse.click(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    await node.locator('dialog:modal').waitFor();
    await node.screenshot({ path: '../../work/modal-caption.png', scale: 'css' });
    const outer = await app.browserWindow(node);
    await outer.evaluate((win) => win.close());
    await node.locator('dialog').waitFor({ state: 'detached', timeout: 3000 });
    await buttons.nth(1).click();
    await node.getByRole('button', { name: '还原', exact: true }).click({ timeout: 3000 });
    await node.getByRole('button', { name: '最大化', exact: true }).waitFor({ timeout: 3000 });
    await node.getByRole('button', { name: 'Agent 设置' }).click();
  }
  assert.equal(await node.getByLabel('思考强度').inputValue(), 'high');
  assert.equal(await node.getByLabel('默认模型').inputValue(), 'test-model');
  await node.getByText('自定义 API Key').click();
  await node.getByLabel('API 地址').fill('https://example.test/v1');
  await node.getByLabel('API Key', { exact: true }).fill('fixture-not-a-real-key');
  await node.screenshot({ path: '../../work/m2-profile.png', scale: 'css' });
  await node.getByText('保存连接').click();
  await node.locator('dialog').waitFor({ state: 'detached' });
  const stored = JSON.parse(readFileSync(join(profile, 'agent-codex.json'), 'utf8'));
  assert.ok(stored.encrypted && !JSON.stringify(stored).includes('fixture-not-a-real-key'));
  await node.getByRole('button', { name: '选择能力' }).click();
  await node.getByText('design-review', { exact: true }).click();
  await node.getByText('完成', { exact: true }).click();
  await node.screenshot({ path: '../../work/m2-config.png', scale: 'css' });
  await node.getByText('添加字段').click();
  await node.getByLabel('字段名').fill('risks');
  await node.getByLabel('字段类型').selectOption('list');
  await node.getByLabel('字段说明').fill('待核实的交互风险');
  await node.getByText('预览输出格式').click();
  await node.locator('.config details pre').scrollIntoViewIfNeeded();
  await node.screenshot({ path: '../../work/m2-fields.png', scale: 'css' });
  await node.getByText('保存', { exact: true }).click();
  await node.getByText('已保存', { exact: true }).waitFor();
  await node.close();
  await clickEdge(0);
  await p.getByLabel('risks').check();
  await p.getByLabel('最终结果').uncheck();
  await shot('link');
  await p.keyboard.press('Escape');
  await clickEdge(1);
  await btn('提交审查').click();
  await p.keyboard.press('Escape');
  await clickEdge(2);
  await btn('顺序执行').click();
  await p.keyboard.press('Escape');
  await shot('contracts');
  await p.getByTitle('提交模拟任务').click();
  await completed();
  const [sample] = await records();
  const [aa, bb, cc, dd] = sample.run.nodes.map((n) => n.attempts[0].command.input);
  assert.equal(aa.agent, 'codex');
  assert.equal(aa.capabilities.length, 2);
  assert.deepEqual(JSON.parse(bb.upstream[0].text), { risks: ['需求分析师'] });
  assert.equal(cc.upstream[0].kind, 'review');
  assert.match(cc.upstream[0].text, /需求分析师（模拟输出）/);
  assert.deepEqual(
    dd.upstream.map((u) => u.nodeId),
    ['C'],
  );
  assert.ok(!JSON.stringify(sample).includes('fixture-not-a-real-key'));

  assert.deepEqual(errors, []);
} finally {
  await app.close();
}
