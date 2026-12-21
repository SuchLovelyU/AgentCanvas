import { contextBridge, ipcRenderer } from 'electron';
import type { Desktop } from '../shared/api';
contextBridge.exposeInMainWorld('studio', {
  info: () => ipcRenderer.invoke('studio:info'),
} satisfies Desktop);
