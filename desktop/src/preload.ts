import { contextBridge, ipcRenderer } from 'electron';
contextBridge.exposeInMainWorld('thingyBridge', {
  send: (m: any) => ipcRenderer.send('thingy', m),
  onMessage: (cb: (m: any) => void) => { ipcRenderer.on('thingy', (_e, m) => cb(m)); },
  // settings window only
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSetting: (id: string, value: any) => ipcRenderer.send('settings:set', id, value),
});
