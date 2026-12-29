import { useCallback, useEffect, useRef, useState } from 'react';
import type { WeatherResponse } from '../types';

const weatherCache: Record<string, { data: WeatherResponse; expiresAt: number }> = {};

export function useWeather(lat: number, lng: number) {
  const [data, setData] = useState<WeatherResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const lastKeyRef = useRef<string | null>(null);

  const roundedLat = Number.isFinite(lat) ? lat.toFixed(2) : '';
  const roundedLng = Number.isFinite(lng) ? lng.toFixed(2) : '';
  const cacheKey = `${roundedLat},${roundedLng}`;

  useEffect(() => {
    if (!roundedLat || !roundedLng) return;

    const cached = weatherCache[cacheKey];
    if (cached && cached.expiresAt > Date.now() && refreshTick === 0) {
      setData(cached.data);
      setError(null);
      setLoading(false);
      return;
    }

    const reqKey = `${cacheKey}:${refreshTick}`;
    if (lastKeyRef.current === reqKey && data) return;

    const controller = new AbortController();
    let active = true;
    lastKeyRef.current = reqKey;

    setLoading(true);
    setError(null);

    fetch(`/api/weather?lat=${encodeURIComponent(roundedLat)}&lng=${encodeURIComponent(roundedLng)}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (res.status === 429) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json?.error || `Weather request failed (${res.status})`);
        }
        return json as WeatherResponse;
      })
      .then((payload) => {
        if (!active) return;
        weatherCache[cacheKey] = { data: payload, expiresAt: Date.now() + 10 * 60 * 1000 };
        setData(payload);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active || (err instanceof DOMException && err.name === 'AbortError')) return;
        setError(err instanceof Error ? err.message : 'Unable to load weather forecast.');
        setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [cacheKey, roundedLat, roundedLng, refreshTick]);

  const refresh = useCallback(() => {
    delete weatherCache[cacheKey];
    lastKeyRef.current = null;
    setRefreshTick((t) => t + 1);
  }, [cacheKey]);

  return { data, loading, error, refresh };
}
