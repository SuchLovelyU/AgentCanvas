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
  assert.deepEqual(errors, []);
} finally {
  await app.close();
}
