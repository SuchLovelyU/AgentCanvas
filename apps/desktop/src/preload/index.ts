import { contextBridge, ipcRenderer } from 'electron';
import type { Desktop } from '../shared/api';
contextBridge.exposeInMainWorld('studio', {
  load: () => ipcRenderer.invoke('studio:load'),
  save: (s) => ipcRenderer.invoke('studio:save', s),
  info: () => ipcRenderer.invoke('studio:info'),
} satisfies Desktop);
