import { contextBridge, ipcRenderer } from 'electron';
import type { Desktop } from '../shared/api';
contextBridge.exposeInMainWorld('studio', {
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
