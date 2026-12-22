import { discover } from './discover';
import { connectionStore } from './connections';
import { Runtime } from './runtime';
import { inventory, versions, manage } from './installations';
import { copyFile, unlink } from 'node:fs/promises';
import { fileStore } from './attachments';
import { attachment } from '../shared/attachments';
import { dialog, shell, protocol, net } from 'electron';
import { workspaceStore, runArchive } from './store';
import { app, BrowserWindow, ipcMain, screen } from 'electron';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Desktop } from '../shared/api';

protocol.registerSchemesAsPrivileged([
  { scheme: 'canvas-file', privileges: { standard: true, secure: true, stream: true } },
]);
app.whenReady().then(async () => {
  const page = import.meta.env.DEV
    ? 'http://127.0.0.1:5173/'
    : pathToFileURL(join(__dirname, '../renderer/index.html')).href;
  const win = new BrowserWindow({
    width: 1366,
    height: 820,
    minWidth: 900,
    minHeight: 620,
    show: false,
    titleBarStyle: 'hidden',
    titleBarOverlay: process.platform !== 'win32' && {
      color: '#f6f6f4',
      symbolColor: '#252724',
      height: 48,
    },
    backgroundColor: '#f6f6f4',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true,
      nodeIntegration: false,
      contextIsolation: true,
    },
  });
  win.removeMenu();
  const wc = win.webContents;
  const windows = new Map<string, BrowserWindow>();
  const modal = new Set<string>();
  function register(target: BrowserWindow, name: string) {
    windows.set(name, target);
    target.once('closed', () => {
      windows.delete(name);
      modal.delete(name);
    });
    target.on('close', (event) => {
      if (!modal.has(name) || wc.isDestroyed() || wc.isCrashed()) return;
      event.preventDefault();
      wc.send('window:cancel', name);
    });
  }
  register(win, 'main');
  wc.on('did-start-loading', () => modal.clear());
  ipcMain.handle('window:command', (event, name, command) => {
    trusted(event);
    const target = windows.get(name);
    if (!target || target.isDestroyed()) return false;
    if (command === 'block') modal.add(name);
    if (command === 'release') modal.delete(name);
    if (!modal.has(name)) {
      if (command === 'minimize') target.minimize();
      if (command === 'toggle') target.isMaximized() ? target.unmaximize() : target.maximize();
      if (command === 'close') {
        target.close();
        return false;
      }
    }
    return target.isMaximized();
  });
  // Only local, empty windows rendered by the trusted workspace may be opened.
  wc.setWindowOpenHandler(({ url, frameName }) => {
    if (
      wc.getURL() !== page ||
      url !== 'about:blank' ||
      !/^(editor|library|add|detail|settings|resources)-[a-f0-9-]{36}$/.test(frameName)
    )
      return { action: 'deny' };
    const area = screen.getDisplayMatching(win.getBounds()).workArea;
    const width = Math.min(1160, Math.round(area.width * 0.9));
    const height = Math.min(754, Math.round(area.height * 0.9), Math.round(width * 0.7));
    return {
      action: 'allow',
      overrideBrowserWindowOptions: {
        width,
        height,
        x: area.x + Math.round((area.width - width) / 2),
        y: area.y + Math.round((area.height - height) / 2),
        minWidth: Math.min(800, width),
        minHeight: Math.min(510, height),
        titleBarStyle: 'hidden',
        titleBarOverlay: process.platform !== 'win32' && {
          color: '#f7f8fa',
          symbolColor: '#454d5e',
          height: 46,
        },
        autoHideMenuBar: true,
        backgroundColor: '#fafbfc',
        webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
      },
    };
  });
  wc.on('did-create-window', (child, { frameName }) => {
    register(child, frameName);
    child.removeMenu();
    child.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    child.webContents.on('will-navigate', (event) => event.preventDefault());
  });
  wc.on('will-navigate', (e) => e.preventDefault());
  wc.session.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
  wc.session.setPermissionCheckHandler(() => false);
  function trusted(event: Electron.IpcMainInvokeEvent) {
    if (event.sender !== wc || event.senderFrame !== wc.mainFrame || event.senderFrame.url !== page)
      throw new Error('来源无效');
  }
  const info: Desktop['info'] = async () => ({ version: app.getVersion(), mode: '本地模拟' });
  ipcMain.handle('studio:info', (e) => {
    trusted(e);
    return info();
  });
  const files = fileStore(join(app.getPath('userData'), 'attachments'));
  protocol.handle('canvas-file', async (request) => {
    const url = new URL(request.url);
    const type = url.searchParams.get('type') ?? '';
    if (
      url.host !== 'local' ||
      ![
        'image/png',
        'image/jpeg',
        'image/gif',
        'image/webp',
        'image/avif',
        'video/mp4',
        'video/webm',
        'video/ogg',
        'audio/mpeg',
        'audio/wav',
        'audio/ogg',
        'audio/mp4',
      ].includes(type)
    )
      return new Response(null, { status: 403 });
    try {
      const range = request.headers.get('range');
      const response = await net.fetch(pathToFileURL(files.file(url.pathname.slice(1))).href, {
        headers: range ? { Range: range } : {},
      });
      const headers = new Headers(response.headers);
      headers.set('Content-Type', type);
      headers.set('X-Content-Type-Options', 'nosniff');
      headers.set('Content-Security-Policy', "default-src 'none'; sandbox");
      return new Response(response.body, { headers, status: response.status });
    } catch {
      return new Response(null, { status: 404 });
    }
  });
  ipcMain.handle('attachment:begin', (e, meta) => {
    trusted(e);
    return files.begin(meta);
  });
  ipcMain.handle('attachment:append', (e, id, data) => {
    trusted(e);
    return files.append(id, data);
  });
  ipcMain.handle('attachment:finish', (e, id, commit) => {
    trusted(e);
    return files.finish(id, commit);
  });
  ipcMain.handle('attachment:export', async (e, value) => {
    trusted(e);
    const item = attachment.parse(value);
    const dest = await dialog.showSaveDialog(win, { defaultPath: item.name });
    if (!dest.canceled) await copyFile(files.file(item.id), dest.filePath);
  });
  wc.on('did-start-loading', () => void files.cancel());
  wc.on('destroyed', () => void files.cancel());
  const profiles = connectionStore(app.getPath('userData'));
  ipcMain.handle('studio:inventory', (e) => {
    trusted(e);
    return inventory();
  });
  ipcMain.handle('studio:versions', (e) => {
    trusted(e);
    return versions();
  });
  ipcMain.handle('studio:manage', async (e, agent, path, en) => {
    trusted(e);
    if (typeof agent !== 'string' || (path !== undefined && typeof path !== 'string'))
      throw Error('invalid');
    try {
      return await manage(
        agent as import('../shared/agents').Provider,
        path,
        async (detail) =>
          (
            await dialog.showMessageBox(BrowserWindow.getFocusedWindow() ?? win, {
              type: 'question',
              message: en ? 'Change the local Agent installation?' : '确认更改本机 Agent 安装？',
              detail,
              buttons: en ? ['Cancel', 'Continue'] : ['取消', '继续'],
              defaultId: 0,
              cancelId: 0,
            })
          ).response === 1,
        () => shell.openExternal('ms-windows-store://downloadsandupdates'),
      );
    } catch {
      throw Error('install failed');
    }
  });
  ipcMain.handle('studio:resources', (e) => {
    trusted(e);
    return discover(app.getPath('home'), process.env.CODEX_HOME);
  });
  ipcMain.handle('studio:connection', (e, agent) => {
    trusted(e);
    return profiles.read(agent);
  });
  ipcMain.handle('studio:configure', (e, v) => {
    trusted(e);
    try {
      profiles.save(v);
    } catch {
      throw Error('无法安全保存连接设置');
    }
  });
  const store = workspaceStore(join(app.getPath('userData'), 'studio-v1.json'));
  const linkedFiles = (space: import('../shared/space').Space | null) =>
    new Set(space?.flows.flatMap((flow) => flow.attachments?.map((a) => a.id) ?? []));
  let links = new Set<string>();
  ipcMain.handle('studio:load', (e) => {
    trusted(e);
    const saved = store.load();
    links = linkedFiles(saved);
    return saved;
  });
  ipcMain.handle('studio:save', (e, data) => {
    trusted(e);
    store.save(data);
    const retained = linkedFiles(data);
    const removed = [...links].filter((id) => !retained.has(id));
    links = retained;
    if (removed.length) {
      const records = runtime.list();
      for (const id of removed)
        if (!records.some((r) => r.flow.attachments?.some((item) => item.id === id)))
          void unlink(files.file(id)).catch(() => {});
    }
  });
  const runtime = new Runtime(runArchive(join(app.getPath('userData'), 'runs-v1')), (record) => {
    if (!wc.isDestroyed() && wc.getURL() === page) wc.send('studio:update', record);
  });
  ipcMain.handle('studio:records', (e) => {
    trusted(e);
    return runtime.list();
  });
  ipcMain.handle('studio:control', (e, data) => {
    trusted(e);
    if (data?.type === 'start' && Array.isArray(data.flow?.nodes))
      for (const node of data.flow.nodes) {
        if (node?.agent && node.agent !== 'mock' && node.capabilities === undefined)
          node.capabilities = profiles.read(node.agent).capabilities;
      }
    return runtime.control(data);
  });
  let stopping = false;
  win.on('close', (e) => {
    if (e.defaultPrevented) return;
    const active = runtime.active();
    if (!active.length) return;
    e.preventDefault();
    if (stopping) return;
    if (
      dialog.showMessageBoxSync(win, {
        type: 'question',
        message: '取消正在执行的模拟任务并退出？',
        buttons: ['返回', '取消任务并退出'],
        cancelId: 0,
      }) !== 1
    )
      return;
    stopping = true;
    for (const item of active)
      runtime.control({ type: 'cancel', command: crypto.randomUUID(), id: item.id });
    const wait = () => {
      if (runtime.active().length) setTimeout(wait, 30);
      else win.close();
    };
    setImmediate(wait);
  });
  win.once('ready-to-show', () => win.show());
  await win.loadURL(page);
});
app.on('window-all-closed', () => app.quit());
