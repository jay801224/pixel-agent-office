/**
 * Preload script — exposes IPC bridge to the renderer.
 *
 * The renderer sees `window.pixelAgentsIPC` which mimics
 * the VS Code webview postMessage/onMessage protocol.
 */

import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('pixelAgentsIPC', {
  postMessage: (msg: unknown) => {
    ipcRenderer.send('webview-message', msg);
  },
  onMessage: (callback: (msg: unknown) => void) => {
    ipcRenderer.on('message', (_event, msg) => {
      callback(msg);
    });
  },
});
