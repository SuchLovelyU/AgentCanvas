import { workspaceStore } from './store';
import { app, BrowserWindow, ipcMain } from 'electron';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Desktop } from '../shared/api';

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
    titleBarOverlay: { color: '#f6f6f4', symbolColor: '#252724', height: 48 },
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
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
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
  const store = workspaceStore(join(app.getPath('userData'), 'studio-v1.json'));
  ipcMain.handle('studio:load', (e) => {
    trusted(e);
    return store.load();
  });
  ipcMain.handle('studio:save', (e, data) => {
    trusted(e);
    store.save(data);
  });
  win.once('ready-to-show', () => win.show());
  await win.loadURL(page);
});
app.on('window-all-closed', () => app.quit());
