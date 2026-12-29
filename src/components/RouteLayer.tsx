import { useEffect, useRef } from 'react';
import { useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import type { LatLngPoint, RouteSummary, TravelModeKey } from '../types';

type ComputeRoutesPromise = ReturnType<typeof google.maps.routes.Route.computeRoutes>;

interface RouteLayerProps {
  origin: LatLngPoint | null;
  destination: LatLngPoint | null;
  intermediates?: LatLngPoint[];
  travelMode: TravelModeKey;
  strokeColor?: string;
  onSummary?: (summary: RouteSummary | null) => void;
  onLoadingChange?: (loading: boolean) => void;
  onError?: (message: string | null) => void;
}

function serializePoint(pt: LatLngPoint | null | undefined): string {
  if (!pt || !Number.isFinite(pt.lat) || !Number.isFinite(pt.lng)) return '';
  return `${pt.lat.toFixed(5)},${pt.lng.toFixed(5)}`;
}

export function RouteLayer({
  origin,
  destination,
  intermediates,
  travelMode,
  strokeColor = '#0f766e',
  onSummary,
  onLoadingChange,
  onError,
}: RouteLayerProps) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{ key: string; promise: ComputeRoutesPromise } | null>(null);

  const originRef = useRef(origin);
  const destRef = useRef(destination);
  const interRef = useRef(intermediates);
  const onSummaryRef = useRef(onSummary);
  const onLoadingRef = useRef(onLoadingChange);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    originRef.current = origin;
    destRef.current = destination;
    interRef.current = intermediates;
    onSummaryRef.current = onSummary;
    onLoadingRef.current = onLoadingChange;
    onErrorRef.current = onError;
  });

  const originKey = serializePoint(origin);
  const destKey = serializePoint(destination);
  const interKey = (intermediates ?? []).map(serializePoint).filter(Boolean).join('|');

  useEffect(() => {
    if (!originKey || !destKey) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;
      inFlightRef.current = null;
      onSummaryRef.current?.(null);
      onErrorRef.current?.(null);
      onLoadingRef.current?.(false);
      return;
    }

    if (!routesLib || !map) {
      return;
    }

    const requestKey = `${originKey}->${interKey}->${destKey}:${travelMode}`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      onLoadingRef.current?.(false);
      return;
    }

    let cancelled = false;
    let activePromise: ComputeRoutesPromise;

    if (inFlightRef.current?.key === requestKey) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      const waypointList = (interRef.current ?? []).filter((pt) => serializePoint(pt) !== '');
      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: originRef.current!,
        destination: destRef.current!,
        ...(waypointList.length > 0
          ? { intermediates: waypointList.map((location) => ({ location })) }
          : {}),
        travelMode: travelMode as google.maps.TravelMode,
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      };

      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    onErrorRef.current?.(null);
    onLoadingRef.current?.(true);

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        onLoadingRef.current?.(false);

        if (!routes || routes.length === 0) {
          onSummaryRef.current?.(null);
          onErrorRef.current?.('No route available for this travel mode.');
          return;
        }

        const primaryRoute = routes[0];
        const created = primaryRoute.createPolylines();
        created.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor,
            strokeWeight: 5,
            strokeOpacity: 0.9,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = created;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport, { top: 48, right: 48, bottom: 48, left: 48 });
        }

        onSummaryRef.current?.({
          distanceMeters: primaryRoute.distanceMeters ?? 0,
          durationMillis: primaryRoute.durationMillis ?? 0,
          travelMode,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        onLoadingRef.current?.(false);
        onSummaryRef.current?.(null);

        const msg = String(err);
        if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429') || msg.includes('OVER_QUERY_LIMIT')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        onErrorRef.current?.('Unable to calculate route right now. Try another travel mode.');
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, originKey, destKey, interKey, travelMode, strokeColor]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}
