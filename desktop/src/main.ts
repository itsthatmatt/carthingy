// Thingy desktop: the same room as on the Car Thing, in a small window. No DeskThing and no Car Thing are necessary.
import { app, BrowserWindow, Menu, ipcMain, shell } from 'electron';
import path from 'node:path';
import fs from 'node:fs';

const W = 800, H = 480;
let win: BrowserWindow | null = null, setWin: BrowserWindow | null = null;
let pc: any = null;            // the PC part (shim of the DeskThing server object)

const file = () => path.join(app.getPath('userData'), 'settings.json');
type Store = { values: Record<string, any>; onTop: boolean; scale: number };
const store: Store = { values: {}, onTop: false, scale: 1 };
function load() { try { Object.assign(store, JSON.parse(fs.readFileSync(file(), 'utf8'))); } catch { /* first start */ } }
function save() { try { fs.mkdirSync(path.dirname(file()), { recursive: true }); fs.writeFileSync(file(), JSON.stringify(store, null, 2)); } catch (e) { console.error('[settings]', e); } }

(globalThis as any).__thingyHost = {
  send(m: any) { if (win && !win.isDestroyed()) win.webContents.send('thingy', m); },
  loadSettings: () => store.values,
  attach(d: any) { pc = d; },
};

function setScale(s: number) {
  store.scale = s; save();
  if (!win) return;
  win.setContentSize(Math.round(W * s), Math.round(H * s));
  win.webContents.setZoomFactor(s);
  menu();
}
function menu() {
  const scale = (s: number, label: string) => ({ label, type: 'radio' as const, checked: store.scale === s, click: () => setScale(s) });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'Thingy', submenu: [
      { label: 'Settings…', accelerator: 'CmdOrCtrl+,', click: openSettings },
      { label: 'Always on top', type: 'checkbox', checked: store.onTop, click: i => { store.onTop = i.checked; win?.setAlwaysOnTop(store.onTop); save(); } },
      { type: 'separator' },
      { label: 'Reload', accelerator: 'CmdOrCtrl+R', click: () => win?.webContents.reload() },
      { label: 'Quit', accelerator: 'CmdOrCtrl+Q', click: () => app.quit() },
    ] },
    { label: 'Size', submenu: [scale(1, 'Normal (800 x 480)'), scale(1.5, 'Large (1200 x 720)'), scale(2, 'Extra large (1600 x 960)')] },
    { label: 'Help', submenu: [
      { label: 'Keys: 1-4 tabs, mouse wheel = knob, Enter = press, Esc = back, M = settings', enabled: false },
      { label: 'Thingy on GitHub', click: () => shell.openExternal('https://github.com/itsthatmatt/carthingy') },
    ] },
  ]));
}

function openSettings() {
  if (setWin && !setWin.isDestroyed()) return setWin.focus();
  setWin = new BrowserWindow({ width: 460, height: 620, title: 'Thingy settings', parent: win || undefined, autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true } });
  setWin.setMenu(null);
  setWin.loadFile(path.join(__dirname, 'settings.html'));
}

function createWindow() {
  win = new BrowserWindow({ width: W, height: H, useContentSize: true, resizable: false, maximizable: false, fullscreenable: false,
    title: 'Thingy', backgroundColor: '#000000', alwaysOnTop: store.onTop,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, backgroundThrottling: false } });
  win.loadFile(path.join(__dirname, 'client', 'index.html'));
  win.webContents.on('did-finish-load', () => { if (store.scale !== 1) setScale(store.scale); });
  win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' }; });
  win.on('closed', () => { win = null; });
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(async () => {
    load(); menu(); createWindow();
    ipcMain.on('thingy', (_e, m) => { if (m && typeof m.type === 'string') pc?.emit(m.type, m); });
    ipcMain.handle('settings:get', async () => pc ? await pc.getSettings() : {});
    ipcMain.on('settings:set', async (_e, id: string, value: any) => {
      const s = pc ? await pc.getSettings() : {};
      if (!s[id]) return;
      s[id].value = value; store.values[id] = value; save();
      pc.emit('settings', { payload: s });
    });
    require('./server.cjs');           // loads the PC part; it attaches itself to the host above
    pc?.emit('start');
    app.on('activate', () => { if (!win) createWindow(); });
    // Self check for the build machines: "Thingy --shot=file.png" saves a picture of the window after 8 s and quits.
    const shot = process.argv.find(x => x.startsWith('--shot='));
    if (shot) setTimeout(async () => { const img = await win!.webContents.capturePage(); fs.writeFileSync(shot.slice(7), img.toPNG()); app.quit(); }, 8000);
  });
  app.on('window-all-closed', () => { app.quit(); });
  app.on('before-quit', () => { try { pc?.emit('stop'); } catch { /* closing anyway */ } });
}
