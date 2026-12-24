// The Car Thing's own clock and time zone are often wrong (it has no internet).
// The PC part sends its time and time zone; pcDate() gives a Date whose local
// getters (getHours, getDate...) show the PC's local time.
let skew = 0, pcTz: number | null = null;
export function setPcClock(p: { now?: number; tz?: number }) {
  if (typeof p?.now === 'number') skew = p.now - Date.now();
  if (typeof p?.tz === 'number') pcTz = p.tz;
}
export function pcDate(): Date {
  const devTz = new Date().getTimezoneOffset();
  const shift = pcTz === null ? 0 : (devTz - pcTz) * 60000;
  return new Date(Date.now() + skew + shift);
}
export const pcSynced = () => pcTz !== null;
