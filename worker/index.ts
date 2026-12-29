// Cloudflare Worker entry point with Static Assets support.
// Serves /api/weather at the edge (Google Weather API with Open-Meteo fallback)
// and delegates all other routes to the compiled Vite SPA in ./dist.

export interface WorkerEnv {
  VITE_GOOGLE_MAPS_API_KEY?: string;
  ASSETS: {
    fetch(request: Request): Promise<Response>;
  };
}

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

export async function handleWeatherRequest(
  request: Request,
  apiKey?: string
): Promise<Response> {
  const reqUrl = new URL(request.url);
  const lat = Number(reqUrl.searchParams.get('lat'));
  const lng = Number(reqUrl.searchParams.get('lng'));

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return Response.json(
      { error: 'Valid lat and lng query parameters are required.' },
      { status: 400 }
    );
  }

  const responseHeaders = {
    'Content-Type': 'application/json',
    'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=300',
  };

  if (apiKey && apiKey !== 'MY_GOOGLE_MAPS_API_KEY') {
    try {
      const headers = { 'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio' };
      const curUrl = `https://weather.googleapis.com/v1/currentConditions:lookup?key=${encodeURIComponent(apiKey)}&location.latitude=${lat}&location.longitude=${lng}`;
      const dayUrl = `https://weather.googleapis.com/v1/forecast/days:lookup?key=${encodeURIComponent(apiKey)}&location.latitude=${lat}&location.longitude=${lng}&days=7&pageSize=7`;
      const [curRes, dayRes] = await Promise.all([
        fetch(curUrl, { headers }),
        fetch(dayUrl, { headers }),
      ]);
      if (curRes.ok && dayRes.ok) {
        const cur = (await curRes.json()) as Record<string, any>;
        const dJson = (await dayRes.json()) as Record<string, any>;
        const daily = (dJson.forecastDays ?? []).map((d: Record<string, any>) => {
          const dt = d.displayDate ?? {};
          const dayInfo = d.daytimeForecast ?? {};
          return {
            date: `${dt.year}-${String(dt.month).padStart(2, '0')}-${String(dt.day).padStart(2, '0')}`,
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
        return new Response(
          JSON.stringify({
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
          }),
          { headers: responseHeaders }
        );
      }
    } catch {
      // Fall through to Open-Meteo
    }
  }

  const omUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,wind_speed_10m` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_sum,precipitation_probability_max,wind_speed_10m_max` +
    `&timezone=auto&forecast_days=7`;

  const omRes = await fetch(omUrl);
  if (!omRes.ok) {
    return Response.json({ error: 'Unable to fetch weather forecast.' }, { status: 502 });
  }
  const data = (await omRes.json()) as Record<string, any>;
  const cur = data.current ?? {};
  const d = data.daily ?? {};
  const curCond = mapWmoCode(Number(cur.weather_code ?? 0));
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

  return new Response(
    JSON.stringify({
      source: 'open-meteo',
      location: { lat, lng },
      current: {
        tempC: Number(cur.temperature_2m ?? 0),
        feelsLikeC: Number(cur.apparent_temperature ?? cur.temperature_2m ?? 0),
        conditionText: curCond.text,
        conditionType: curCond.type,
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
    }),
    { headers: responseHeaders }
  );
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api/weather' && request.method === 'GET') {
      return handleWeatherRequest(request, env.VITE_GOOGLE_MAPS_API_KEY);
    }
    return env.ASSETS.fetch(request);
  },
};
