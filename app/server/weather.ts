// Weather from Open-Meteo (free, no key). ZIP code -> place -> current weather.
export type Weather = { kind: string; temp: number | null; isDay: boolean | null; place: string };

function kindOf(code: number): string {
  if (code === 0 || code === 1) return 'clear';
  if (code === 2 || code === 3) return 'cloudy';
  if (code === 45 || code === 48) return 'fog';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95) return 'storm';
  if (code >= 51) return 'rain';
  return 'cloudy';
}

type Place = { latitude: number; longitude: number; name: string };
let auto: Place | null = null;
// No ZIP code set: find the place without a question. First the public address of this PC (city level),
// then the city in the PC's time zone name (for example America/Chicago -> Chicago).
async function autoPlace(): Promise<Place | null> {
  if (auto) return auto;
  try {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 6000);
    const j: any = await (await fetch('https://ipwho.is/?fields=success,city,latitude,longitude', { signal: ctl.signal })).json();
    clearTimeout(t);
    if (j?.success && typeof j.latitude === 'number' && typeof j.longitude === 'number') return auto = { latitude: j.latitude, longitude: j.longitude, name: String(j.city || 'Here') };
  } catch (e) { console.error('[weather] place by address failed', e); }
  try {
    const city = (Intl.DateTimeFormat().resolvedOptions().timeZone || '').split('/').pop()!.replace(/_/g, ' ');
    if (city) {
      const geo: any = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1`)).json();
      if (geo?.results?.[0]) return auto = geo.results[0];
    }
  } catch (e) { console.error('[weather] place by time zone failed', e); }
  return null;
}

export async function getWeather(zip: string): Promise<Weather | null> {
  let loc: Place | null = null;
  if (zip.trim()) {
    const geo: any = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(zip.trim())}&count=1&countryCode=US`)).json();
    loc = geo?.results?.[0] || null;
  }
  if (!loc) loc = await autoPlace();
  if (!loc) return null;
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}` +
    `&current=temperature_2m,weather_code,is_day&temperature_unit=fahrenheit`;
  const cur: any = (await (await fetch(url)).json())?.current;
  if (!cur) return null;
  return { kind: kindOf(cur.weather_code), temp: Math.round(cur.temperature_2m), isDay: cur.is_day === 1, place: loc.name };
}
