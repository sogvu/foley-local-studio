'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const allowed = new Set(['status', 'settings:get', 'settings:save', 'settings:delete-key', 'settings:test', 'settings:test-gemini', 'gemini:usage', 'video:open', 'video:proxy', 'video:scenes', 'library:info', 'library:refresh', 'library:scan', 'library:search', 'library:tags', 'asset:preview', 'preview:chunk', 'preview:assets', 'suggest', 'vision:status', 'vision:plan', 'vision:analyze', 'autosound:plan', 'autosound:run', 'autosound:event', 'bridge:video', 'cancel', 'project:dirty', 'project:save', 'project:open', 'export', 'output:open', 'demo']);
contextBridge.exposeInMainWorld('foley', {
  call: (name, ...args) => { if (!allowed.has(name)) return Promise.reject(new Error('Unknown action')); return ipcRenderer.invoke(name, ...args); },
  onBridge: callback => { const listener = (_event, value) => callback(value); ipcRenderer.on('bridge', listener); return () => ipcRenderer.removeListener('bridge', listener); },
  onProgress: callback => { const listener = (_event, value) => callback(value); ipcRenderer.on('progress', listener); return () => ipcRenderer.removeListener('progress', listener); }
});
