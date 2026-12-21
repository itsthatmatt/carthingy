// Stands in for @deskthing/server in the desktop build. The Electron main process is the host.
import { EventEmitter } from 'node:events';
const host = (globalThis as any).__thingyHost as { send(m: any): void; loadSettings(): Record<string, any>; attach(d: any): void };
const ev = new EventEmitter();
let settings: Record<string, any> = {};
export const DeskThing = {
  on(type: string, cb: (d: any) => void) { ev.on(type, cb); return () => { ev.off(type, cb); }; },
  emit(type: string, data?: any) { ev.emit(type, data); },
  send(m: any) { host.send(m); },
  async initSettings(s: Record<string, any>) {
    const saved = host.loadSettings();
    for (const k of Object.keys(s)) if (k in saved) s[k].value = saved[k];
    settings = s;
  },
  async getSettings() { return settings; },
  setInterval(fn: () => void, ms: number) { const t = setInterval(fn, ms); return () => clearInterval(t); },
};
host.attach(DeskThing);
