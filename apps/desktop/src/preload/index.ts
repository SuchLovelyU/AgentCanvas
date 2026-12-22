import { contextBridge, ipcRenderer } from 'electron';
import type { Desktop } from '../shared/api';
contextBridge.exposeInMainWorld('studio', {
  customCaption: process.platform === 'win32',
  caption: (name, action) => ipcRenderer.invoke('window:command', name, action),
  onCancelModal: (callback) => {
    const listener = (_: Electron.IpcRendererEvent, name: string) => callback(name);
    ipcRenderer.on('window:cancel', listener);
    return () => {
      ipcRenderer.removeListener('window:cancel', listener);
    };
  },
  beginFile: (meta) => ipcRenderer.invoke('attachment:begin', meta),
  appendFile: (id, data) => ipcRenderer.invoke('attachment:append', id, data),
  finishFile: (id, commit) => ipcRenderer.invoke('attachment:finish', id, commit),
  exportFile: (item) => ipcRenderer.invoke('attachment:export', item),
  inventory: () => ipcRenderer.invoke('studio:inventory'),
  versions: () => ipcRenderer.invoke('studio:versions'),
  manage: (agent, path, english) => ipcRenderer.invoke('studio:manage', agent, path, english),
  resources: () => ipcRenderer.invoke('studio:resources'),
  connection: (agent) => ipcRenderer.invoke('studio:connection', agent),
  configure: (data) => ipcRenderer.invoke('studio:configure', data),
  load: () => ipcRenderer.invoke('studio:load'),
  save: (s) => ipcRenderer.invoke('studio:save', s),
  records: () => ipcRenderer.invoke('studio:records'),
  control: (req) => ipcRenderer.invoke('studio:control', req),
  subscribe: (cb) => {
    const listener = (_: Electron.IpcRendererEvent, record: Parameters<typeof cb>[0]) => cb(record);
    ipcRenderer.on('studio:update', listener);
    return () => {
      ipcRenderer.removeListener('studio:update', listener);
    };
  },
  info: () => ipcRenderer.invoke('studio:info'),
} satisfies Desktop);
