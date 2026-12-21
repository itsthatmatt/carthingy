// Stands in for @deskthing/client in the desktop build. Messages go to the PC part through the preload bridge.
type Cb = (d: any) => void;
const subs: Record<string, Set<Cb>> = {};
const bridge = (window as any).thingyBridge;
bridge?.onMessage((m: any) => { subs[m?.type]?.forEach(cb => { try { cb(m); } catch (e) { console.error(e); } }); });
export const DeskThing = {
  on(type: string, cb: Cb) { (subs[type] = subs[type] || new Set()).add(cb); return () => { subs[type].delete(cb); }; },
  send(m: any) { bridge?.send(m); },
  getMusic: async () => undefined,
  getSettings: async () => ({}),
  overrideKeys(_keys: string[]) {},
  formatImageUrl: (u: string) => u,
};
