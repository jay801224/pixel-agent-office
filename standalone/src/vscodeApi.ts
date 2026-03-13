/**
 * Shim that replaces webview-ui/src/vscodeApi.ts for standalone mode.
 *
 * Routes postMessage through Electron IPC instead of VS Code webview API.
 * Also dispatches incoming IPC messages as window 'message' events
 * so useExtensionMessages.ts works unchanged.
 */

declare global {
  interface Window {
    pixelAgentsIPC?: {
      postMessage: (msg: unknown) => void;
      onMessage: (callback: (msg: unknown) => void) => void;
    };
  }
}

// Set up the message listener from main process -> renderer
if (window.pixelAgentsIPC) {
  window.pixelAgentsIPC.onMessage((msg) => {
    window.dispatchEvent(new MessageEvent('message', { data: msg }));
  });
}

export const vscode = {
  postMessage(msg: unknown): void {
    if (window.pixelAgentsIPC) {
      window.pixelAgentsIPC.postMessage(msg);
    }
  },
};
