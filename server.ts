import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = 3000;

function mapWmoCode(code: number): { text: string; type: string } {
  if (code === 0) return { text: 'Clear sky', type: 'CLEAR' };
  if (code === 1) return { text: 'Mostly clear', type: 'MOSTLY_CLEAR' };
  if (code === 2) return { text: 'Partly cloudy', type: 'PARTLY_CLOUDY' };
  if (code === 3) return { text: 'Overcast', type: 'CLOUDY' };
  if (code === 45 || code === 48) return { text: 'Foggy', type: 'FOG' };
  if (code >= 51 && code <= 57) return { text: 'Drizzle', type: 'LIGHT_RAIN' };
  if (code >= 61 && code <= 65) return { text: 'Rain', type: 'RAIN' };
  if (code >= 66 && code <= 67) return { text: 'Freezing rain', type: 'FREEZING_RAIN' };
  if (code >= 71 && code <= 77) return { text: 'Snow', type: 'SNOW' };
  if (code >= 80 && code <= 82) return { text: 'Rain showers', type: 'RAIN_SHOWERS' };
  if (code >= 85 && code <= 86) return { text: 'Snow showers', type: 'SNOW_SHOWERS' };
  if (code >= 95) return { text: 'Thunderstorm', type: 'THUNDERSTORM' };
  return { text: 'Variable', type: 'CLOUDY' };
}

async function fetchGoogleWeather(lat: number, lng: number, apiKey: string) {
  const headers = {
    'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
  };

  const currentUrl = new URL('https://weather.googleapis.com/v1/currentConditions:lookup');
  currentUrl.searchParams.set('key', apiKey);
  currentUrl.searchParams.set('location.latitude', String(lat));
  currentUrl.searchParams.set('location.longitude', String(lng));

  const dailyUrl = new URL('https://weather.googleapis.com/v1/forecast/days:lookup');
  dailyUrl.searchParams.set('key', apiKey);
  dailyUrl.searchParams.set('location.latitude', String(lat));
  dailyUrl.searchParams.set('location.longitude', String(lng));
  dailyUrl.searchParams.set('days', '7');
  dailyUrl.searchParams.set('pageSize', '7');

  const [curRes, dayRes] = await Promise.all([
    fetch(currentUrl.toString(), { headers }),
    fetch(dailyUrl.toString(), { headers }),
  ]);

  if (!curRes.ok || !dayRes.ok) {
    throw new Error(`Google Weather API returned ${curRes.status}/${dayRes.status}`);
  }

  const cur = (await curRes.json()) as Record<string, any>;
  const dailyJson = (await dayRes.json()) as Record<string, any>;

  const daily = (dailyJson.forecastDays ?? []).map((d: Record<string, any>) => {
    const dt = d.displayDate ?? {};
    const date = `${dt.year}-${String(dt.month).padStart(2, '0')}-${String(dt.day).padStart(2, '0')}`;
    const dayInfo = d.daytimeForecast ?? {};
    return {
      date,
      minTempC: d.minTemperature?.degrees ?? 0,
      maxTempC: d.maxTemperature?.degrees ?? 0,
      conditionText: dayInfo.weatherCondition?.description?.text ?? 'Clear',
      conditionType: dayInfo.weatherCondition?.type ?? 'CLEAR',
      precipChance: dayInfo.precipitation?.probability?.percent ?? 0,
      precipMm: dayInfo.precipitation?.qpf?.quantity ?? 0,
      windKph: dayInfo.wind?.speed?.value ?? 0,
      uvMax: dayInfo.uvIndex,
      humidity: dayInfo.relativeHumidity,
      sunrise: d.sunEvents?.sunriseTime,
      sunset: d.sunEvents?.sunsetTime,
      iconUri: dayInfo.weatherCondition?.iconBaseUri
        ? `${dayInfo.weatherCondition.iconBaseUri}.svg`
        : undefined,
    };
  });

  return {
    source: 'google-weather',
    location: { lat, lng },
    current: {
      tempC: cur.temperature?.degrees ?? 0,
      feelsLikeC: cur.feelsLikeTemperature?.degrees ?? cur.temperature?.degrees ?? 0,
      conditionText: cur.weatherCondition?.description?.text ?? 'Clear',
      conditionType: cur.weatherCondition?.type ?? 'CLEAR',
      humidity: cur.relativeHumidity ?? 0,
      windKph: cur.wind?.speed?.value ?? 0,
      uvIndex: cur.uvIndex,
      precipChance: cur.precipitation?.probability?.percent ?? 0,
      cloudCover: cur.cloudCover,
      isDaytime: Boolean(cur.isDaytime ?? true),
      iconUri: cur.weatherCondition?.iconBaseUri
        ? `${cur.weatherCondition.iconBaseUri}.svg`
        : undefined,
      observedAt: cur.currentTime ?? new Date().toISOString(),
      timeZone: cur.timeZone?.id ?? 'UTC',
    },
    daily,
    fetchedAt: new Date().toISOString(),
  };
}

async function fetchOpenMeteoWeather(lat: number, lng: number) {
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.searchParams.set('latitude', String(lat));
  url.searchParams.set('longitude', String(lng));
  url.searchParams.set(
    'current',
    'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,wind_speed_10m'
  );
  url.searchParams.set(
    'daily',
    'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_sum,precipitation_probability_max,wind_speed_10m_max'
  );
  url.searchParams.set('timezone', 'auto');
  url.searchParams.set('forecast_days', '7');

  const res = await fetch(url.toString());
  if (!res.ok) {
    throw new Error(`Open-Meteo returned ${res.status}`);
  }
  const data = (await res.json()) as Record<string, any>;
  const cur = data.current ?? {};
  const d = data.daily ?? {};
  const curCondition = mapWmoCode(Number(cur.weather_code ?? 0));

  const daily = (d.time ?? []).map((date: string, i: number) => {
    const cond = mapWmoCode(Number(d.weather_code?.[i] ?? 0));
    return {
      date,
      minTempC: Number(d.temperature_2m_min?.[i] ?? 0),
      maxTempC: Number(d.temperature_2m_max?.[i] ?? 0),
      conditionText: cond.text,
      conditionType: cond.type,
      precipChance: Number(d.precipitation_probability_max?.[i] ?? 0),
      precipMm: Number(d.precipitation_sum?.[i] ?? 0),
      windKph: Number(d.wind_speed_10m_max?.[i] ?? 0),
      uvMax: Number(d.uv_index_max?.[i] ?? 0),
      sunrise: d.sunrise?.[i],
      sunset: d.sunset?.[i],
    };
  });

  return {
    source: 'open-meteo',
    location: { lat, lng },
    current: {
      tempC: Number(cur.temperature_2m ?? 0),
      feelsLikeC: Number(cur.apparent_temperature ?? cur.temperature_2m ?? 0),
      conditionText: curCondition.text,
      conditionType: curCondition.type,
      humidity: Number(cur.relative_humidity_2m ?? 0),
      windKph: Number(cur.wind_speed_10m ?? 0),
      precipChance: Number(daily[0]?.precipChance ?? 0),
      cloudCover: Number(cur.cloud_cover ?? 0),
      uvIndex: daily[0]?.uvMax,
      isDaytime: Boolean(cur.is_day === 1),
      observedAt: cur.time ?? new Date().toISOString(),
      timeZone: data.timezone ?? 'UTC',
    },
    daily,
    fetchedAt: new Date().toISOString(),
  };
}

app.get('/api/weather', async (req, res) => {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    res.status(400).json({ error: 'Valid lat and lng query parameters are required.' });
    return;
  }

  const mapsKey = process.env.VITE_GOOGLE_MAPS_API_KEY;
  res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=300');

  if (mapsKey && mapsKey !== 'MY_GOOGLE_MAPS_API_KEY') {
    try {
      const payload = await fetchGoogleWeather(lat, lng, mapsKey);
      res.json(payload);
      return;
    } catch {
      // Fallback transparently to Open-Meteo when Weather API SKU is unavailable on the key.
    }
  }

  try {
    const payload = await fetchOpenMeteoWeather(lat, lng);
    res.json(payload);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Unable to fetch weather forecast.',
    });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        watch: process.env.DISABLE_HMR === 'true' ? null : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Roamline server listening on http://localhost:${PORT}`);
  });
}

startServer();
