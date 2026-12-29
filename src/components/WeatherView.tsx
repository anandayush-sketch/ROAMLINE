import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Droplets,
  RefreshCw,
  Sun,
  Sunrise,
  Sunset,
  Wind,
  AlertCircle,
} from 'lucide-react';
import type { LatLngPoint, TempUnit, WeatherResponse } from '../types';
import {
  assessOutdoorSuitability,
  formatShortDate,
  formatTemperature,
  formatWind,
} from '../utils/planner';
import { PlaceSearchInput } from './PlaceSearchInput';

interface WeatherViewProps {
  origin: LatLngPoint;
  originLabel: string;
  onOriginChange: (point: LatLngPoint, label: string) => void;
  weather: WeatherResponse | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  tempUnit: TempUnit;
  onTempUnitChange: (unit: TempUnit) => void;
}

function WeatherGlyph({ type, className = 'w-6 h-6' }: { type: string; className?: string }) {
  const t = type.toUpperCase();
  if (t.includes('THUNDER')) return <CloudLightning className={className} aria-hidden="true" />;
  if (t.includes('SNOW')) return <CloudSnow className={className} aria-hidden="true" />;
  if (t.includes('DRIZZLE') || t.includes('LIGHT_RAIN')) return <CloudDrizzle className={className} aria-hidden="true" />;
  if (t.includes('RAIN') || t.includes('SHOWER')) return <CloudRain className={className} aria-hidden="true" />;
  if (t.includes('FOG')) return <CloudFog className={className} aria-hidden="true" />;
  if (t.includes('PARTLY') || t.includes('MOSTLY_CLEAR')) return <CloudSun className={className} aria-hidden="true" />;
  if (t.includes('CLOUD') || t.includes('OVERCAST')) return <Cloud className={className} aria-hidden="true" />;
  return <Sun className={className} aria-hidden="true" />;
}

function formatClock(iso?: string, timeZone?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  try {
    return d.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      timeZone: timeZone || undefined,
    });
  } catch {
    return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  }
}

export function WeatherView({
  origin,
  originLabel,
  onOriginChange,
  weather,
  loading,
  error,
  onRefresh,
  tempUnit,
  onTempUnitChange,
}: WeatherViewProps) {
  return (
    <main className="max-w-[1160px] mx-auto px-5 md:px-8 py-8 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#E5E7EB] pb-6">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#0F172A]">
            Weather Forecast
          </h1>
          <p className="text-sm text-[#526071] mt-1">
            7-day travel conditions and outdoor readiness for {originLabel}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <PlaceSearchInput
            placeholder="Search another city..."
            locationBiasCenter={origin}
            onSelect={(res) => onOriginChange(res.location, res.name)}
            className="w-60 sm:w-64"
          />

          <div className="flex items-center p-0.5 bg-[#E2E8F0] rounded-lg" role="group" aria-label="Temperature unit">
            <button
              type="button"
              onClick={() => onTempUnitChange('C')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                tempUnit === 'C' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-[#526071]'
              }`}
            >
              °C
            </button>
            <button
              type="button"
              onClick={() => onTempUnitChange('F')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                tempUnit === 'F' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-[#526071]'
              }`}
            >
              °F
            </button>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            aria-label="Refresh weather forecast"
            className="h-10 px-3.5 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F7F8FA] text-sm font-medium text-[#0F172A] inline-flex items-center gap-1.5 disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && !weather && (
        <div className="bg-white border border-[#FECACA] rounded-xl p-6 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-[#991B1B] shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="text-sm font-medium text-[#0F172A]">Weather forecast unavailable</p>
            <p className="text-xs text-[#526071] mt-1">{error}</p>
          </div>
        </div>
      )}

      {loading && !weather && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-pulse">
          <div className="h-44 rounded-xl bg-[#E5E7EB]" />
          <div className="lg:col-span-2 h-44 rounded-xl bg-[#E5E7EB]" />
        </div>
      )}

      {weather && (
        <>
          <section
            className="bg-white border border-[#E5E7EB] rounded-xl p-6 md:p-8 flex flex-col md:flex-row md:items-center justify-between gap-8"
            aria-label="Current weather conditions"
          >
            <div className="flex items-center gap-5">
              <div className="w-16 h-16 rounded-xl bg-[#F0FDFA] text-[#0F766E] flex items-center justify-center shrink-0">
                <WeatherGlyph type={weather.current.conditionType} className="w-9 h-9" />
              </div>
              <div>
                <div className="flex items-baseline gap-3">
                  <span className="font-mono text-5xl font-medium tracking-tight text-[#0F172A] tabular-nums">
                    {formatTemperature(weather.current.tempC, tempUnit)}
                  </span>
                  <span className="text-sm text-[#526071] tabular-nums">
                    Feels like {formatTemperature(weather.current.feelsLikeC, tempUnit)}
                  </span>
                </div>
                <p className="mt-1 text-base font-medium text-[#0F172A]">
                  {weather.current.conditionText}
                  <span className="text-[#526071] font-normal"> · {originLabel}</span>
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 border-t md:border-t-0 md:border-l border-[#E5E7EB] pt-5 md:pt-0 md:pl-8 tabular-nums">
              <div>
                <div className="text-xs text-[#526071]">Humidity</div>
                <div className="font-mono text-lg font-medium text-[#0F172A] mt-0.5">
                  {Math.round(weather.current.humidity)}%
                </div>
              </div>
              <div>
                <div className="text-xs text-[#526071]">Wind</div>
                <div className="font-mono text-lg font-medium text-[#0F172A] mt-0.5">
                  {formatWind(weather.current.windKph, tempUnit)}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#526071]">Rain chance</div>
                <div className="font-mono text-lg font-medium text-[#0F172A] mt-0.5">
                  {Math.round(weather.current.precipChance)}%
                </div>
              </div>
              <div>
                <div className="text-xs text-[#526071]">Peak UV</div>
                <div className="font-mono text-lg font-medium text-[#0F172A] mt-0.5">
                  {weather.current.uvIndex !== undefined
                    ? Math.round(weather.current.uvIndex)
                    : '—'}
                </div>
              </div>
            </div>
          </section>

          <section aria-label="7-day forecast">
            <div className="flex items-baseline justify-between mb-4">
              <h2 className="font-display text-xl font-semibold text-[#0F172A]">
                7-Day Outlook
              </h2>
              <span className="text-xs text-[#526071]">
                {weather.current.timeZone} · Updated via{' '}
                {weather.source === 'google-weather' ? 'Google Maps Weather' : 'Open-Meteo'}
              </span>
            </div>

            <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E5E7EB] text-xs font-medium text-[#526071] bg-[#F7F8FA]">
                      <th className="py-3 px-5">Day</th>
                      <th className="py-3 px-4">Condition</th>
                      <th className="py-3 px-4 text-right">Low / High</th>
                      <th className="py-3 px-4 text-right">Rain</th>
                      <th className="py-3 px-4 text-right">Wind</th>
                      <th className="py-3 px-4">Daylight</th>
                      <th className="py-3 px-5">Travel Guidance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB] text-sm tabular-nums">
                    {weather.daily.map((day, idx) => {
                      const suit = assessOutdoorSuitability(day);
                      const suitColor =
                        suit.tone === 'good'
                          ? 'text-[#0F766E]'
                          : suit.tone === 'caution'
                          ? 'text-[#B45309]'
                          : 'text-[#991B1B]';
                      return (
                        <tr key={day.date} className="hover:bg-[#F7F8FA] transition-colors">
                          <td className="py-3.5 px-5 font-medium text-[#0F172A] whitespace-nowrap">
                            {idx === 0 ? 'Today' : formatShortDate(day.date)}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className="inline-flex items-center gap-2 text-[#334155]">
                              <WeatherGlyph
                                type={day.conditionType}
                                className="w-4 h-4 text-[#0F766E]"
                              />
                              {day.conditionText}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono whitespace-nowrap">
                            <span className="text-[#526071]">
                              {formatTemperature(day.minTempC, tempUnit)}
                            </span>
                            <span className="text-[#CBD5E1] mx-1">/</span>
                            <span className="font-medium text-[#0F172A]">
                              {formatTemperature(day.maxTempC, tempUnit)}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap text-[#334155]">
                            <span className="inline-flex items-center justify-end gap-1 font-mono">
                              <Droplets className="w-3.5 h-3.5 text-[#526071]" aria-hidden="true" />
                              {Math.round(day.precipChance)}%
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono whitespace-nowrap text-[#334155]">
                            <span className="inline-flex items-center justify-end gap-1">
                              <Wind className="w-3.5 h-3.5 text-[#526071]" aria-hidden="true" />
                              {formatWind(day.windKph, tempUnit)}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap text-xs text-[#526071] font-mono">
                            <div className="flex items-center gap-2">
                              <span className="inline-flex items-center gap-1">
                                <Sunrise className="w-3.5 h-3.5" aria-hidden="true" />
                                {formatClock(day.sunrise, weather.current.timeZone)}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1">
                                <Sunset className="w-3.5 h-3.5" aria-hidden="true" />
                                {formatClock(day.sunset, weather.current.timeZone)}
                              </span>
                            </div>
                          </td>
                          <td className="py-3.5 px-5 min-w-[200px]">
                            <div className={`text-xs font-semibold ${suitColor}`}>{suit.label}</div>
                            <div className="text-xs text-[#526071]">{suit.advice}</div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </>
      )}
    </main>
  );
}
