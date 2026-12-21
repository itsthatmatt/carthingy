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

export async function getWeather(zip: string): Promise<Weather | null> {
  const geo: any = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(zip)}&count=1&countryCode=US`)).json();
  const loc = geo?.results?.[0];
  if (!loc) return null;
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}` +
    `&current=temperature_2m,weather_code,is_day&temperature_unit=fahrenheit`;
  const cur: any = (await (await fetch(url)).json())?.current;
  if (!cur) return null;
  return { kind: kindOf(cur.weather_code), temp: Math.round(cur.temperature_2m), isDay: cur.is_day === 1, place: loc.name };
}
