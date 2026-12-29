import { useCallback, useEffect, useMemo, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import type { AppView, ItineraryStop, LatLngPoint, PlaceSummary, TempUnit, TripPlan } from './types';
import {
  DEFAULT_CENTER,
  createStarterTrip,
  loadActiveTripId,
  loadTempUnit,
  loadTrips,
  saveActiveTripId,
  saveTempUnit,
  saveTrips,
} from './utils/storage';
import { useWeather } from './hooks/useWeather';
import { ExploreView } from './components/ExploreView';
import { PlannerView } from './components/PlannerView';
import { WeatherView } from './components/WeatherView';
import { SavedTripsView } from './components/SavedTripsView';
import { AddToTripModal, CreateTripModal } from './components/Modals';

const NAV_ITEMS: Array<{ key: AppView; label: string }> = [
  { key: 'explore', label: 'Explore' },
  { key: 'planner', label: 'Planner' },
  { key: 'weather', label: 'Weather' },
  { key: 'trips', label: 'Saved Trips' },
];

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || '';
const HAS_MAPS_KEY = Boolean(MAPS_API_KEY && MAPS_API_KEY !== 'MY_GOOGLE_MAPS_API_KEY');

function AppShell() {
  const [view, setView] = useState<AppView>('explore');
  const [trips, setTrips] = useState<TripPlan[]>(() => loadTrips());
  const [activeTripId, setActiveTripId] = useState<string>(() => {
    const initial = loadTrips();
    const saved = loadActiveTripId(initial[0]?.id ?? 'starter-vacation');
    return initial.some((t) => t.id === saved) ? saved : initial[0]?.id ?? '';
  });

  const [origin, setOrigin] = useState<LatLngPoint>(DEFAULT_CENTER);
  const [originLabel, setOriginLabel] = useState<string>('San Francisco, CA');
  const [tempUnit, setTempUnit] = useState<TempUnit>(() => loadTempUnit());

  const [createOpen, setCreateOpen] = useState(false);
  const [pendingPlace, setPendingPlace] = useState<PlaceSummary | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  const weatherState = useWeather(origin.lat, origin.lng);

  useEffect(() => {
    saveTrips(trips);
  }, [trips]);

  useEffect(() => {
    saveActiveTripId(activeTripId);
  }, [activeTripId]);

  useEffect(() => {
    saveTempUnit(tempUnit);
  }, [tempUnit]);

  useEffect(() => {
    const onQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  const activeTrip = useMemo(
    () => trips.find((t) => t.id === activeTripId) ?? trips[0] ?? createStarterTrip(),
    [trips, activeTripId]
  );

  const handleOriginChange = useCallback((pt: LatLngPoint, label: string) => {
    setOrigin(pt);
    setOriginLabel(label);
  }, []);

  const handleCreateTrip = useCallback((newTrip: TripPlan) => {
    setTrips((prev) => [newTrip, ...prev]);
    setActiveTripId(newTrip.id);
    setOrigin(newTrip.destinationCenter);
    setOriginLabel(newTrip.destination);
    setView('planner');
    setToast(`Created "${newTrip.name}"`);
  }, []);

  const handleUpdateTrip = useCallback((updated: TripPlan) => {
    setTrips((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
  }, []);

  const handleAddStopToTrip = useCallback((tripId: string, stop: ItineraryStop) => {
    setTrips((prev) =>
      prev.map((t) =>
        t.id === tripId
          ? { ...t, stops: [...t.stops, stop], updatedAt: new Date().toISOString() }
          : t
      )
    );
    setActiveTripId(tripId);
    setToast(`Added "${stop.title}" to Day ${stop.dayNumber}`);
  }, []);

  const handleDuplicateTrip = useCallback(
    (id: string) => {
      const source = trips.find((t) => t.id === id);
      if (!source) return;
      const nowIso = new Date().toISOString();
      const copy: TripPlan = {
        ...source,
        id: `trip-${Date.now()}`,
        name: `${source.name} (Copy)`,
        stops: source.stops.map((s, idx) => ({ ...s, id: `stop-${Date.now()}-${idx}` })),
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setTrips((prev) => [copy, ...prev]);
      setToast(`Duplicated "${source.name}"`);
    },
    [trips]
  );

  const handleDeleteTrip = useCallback(
    (id: string) => {
      setTrips((prev) => {
        const remaining = prev.filter((t) => t.id !== id);
        if (remaining.length === 0) {
          const starter = createStarterTrip();
          setActiveTripId(starter.id);
          return [starter];
        }
        if (activeTripId === id) {
          setActiveTripId(remaining[0].id);
        }
        return remaining;
      });
      setToast('Trip removed');
    },
    [activeTripId]
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8FA] text-[#0F172A]">
      {quotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* 3-zone top bar contract: Brand wordmark | Nav links | Primary action */}
      <header className="sticky top-0 z-30 bg-white border-b border-[#E5E7EB]">
        <div className="h-[61px] px-4 md:px-6 flex items-center justify-between gap-4 md:gap-8">
          <button
            type="button"
            onClick={() => setView('explore')}
            className="font-display text-lg font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0"
          >
            Roamline
          </button>

          <nav className="hidden md:flex items-center gap-7" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setView(item.key)}
                aria-current={view === item.key ? 'page' : undefined}
                className={`text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  view === item.key
                    ? 'border-[#0F766E] text-[#0F172A]'
                    : 'border-transparent text-[#526071] hover:text-[#0F172A]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="px-4 py-2 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
            >
              New Trip
            </button>
          </div>
        </div>

        <nav
          className="md:hidden grid grid-cols-4 border-t border-[#E5E7EB] bg-white"
          aria-label="Mobile navigation"
        >
          {NAV_ITEMS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setView(item.key)}
              aria-current={view === item.key ? 'page' : undefined}
              className={`h-10 text-xs font-medium whitespace-nowrap border-b-2 transition-colors ${
                view === item.key
                  ? 'border-[#0F766E] text-[#0F172A] bg-[#F7F8FA]/60'
                  : 'border-transparent text-[#526071]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </header>

      <div className="flex-1">
        {view === 'explore' && (
          <ExploreView
            origin={origin}
            originLabel={originLabel}
            onOriginChange={handleOriginChange}
            weather={weatherState.data}
            tempUnit={tempUnit}
            onOpenWeather={() => setView('weather')}
            onRequestAddPlace={(place) => setPendingPlace(place)}
            hasMapsKey={HAS_MAPS_KEY}
          />
        )}

        {view === 'planner' && (
          <PlannerView
            trip={activeTrip}
            trips={trips}
            weather={weatherState.data}
            tempUnit={tempUnit}
            hasMapsKey={HAS_MAPS_KEY}
            onSelectTrip={setActiveTripId}
            onUpdateTrip={handleUpdateTrip}
            onExploreDestination={() => {
              setOrigin(activeTrip.destinationCenter);
              setOriginLabel(activeTrip.destination);
              setView('explore');
            }}
          />
        )}

        {view === 'weather' && (
          <WeatherView
            origin={origin}
            originLabel={originLabel}
            onOriginChange={handleOriginChange}
            weather={weatherState.data}
            loading={weatherState.loading}
            error={weatherState.error}
            onRefresh={weatherState.refresh}
            tempUnit={tempUnit}
            onTempUnitChange={setTempUnit}
          />
        )}

        {view === 'trips' && (
          <SavedTripsView
            trips={trips}
            activeTripId={activeTrip.id}
            onOpenTrip={(id) => {
              setActiveTripId(id);
              const found = trips.find((t) => t.id === id);
              if (found) {
                setOrigin(found.destinationCenter);
                setOriginLabel(found.destination);
              }
              setView('planner');
            }}
            onCreateTrip={() => setCreateOpen(true)}
            onDuplicateTrip={handleDuplicateTrip}
            onDeleteTrip={handleDeleteTrip}
          />
        )}
      </div>

      {view !== 'explore' && (
        <footer className="border-t border-[#E5E7EB] bg-white px-6 py-4 text-xs text-[#526071] flex flex-wrap items-center justify-between gap-2">
          <span>Roamline · Edge-ready travel planner</span>
          <span>Map data &amp; reviews provided by Google Maps Platform</span>
        </footer>
      )}

      <CreateTripModal
        open={createOpen}
        defaultCenter={origin}
        defaultDestination={originLabel}
        onClose={() => setCreateOpen(false)}
        onCreate={handleCreateTrip}
      />

      <AddToTripModal
        place={pendingPlace}
        trips={trips}
        activeTripId={activeTrip.id}
        onClose={() => setPendingPlace(null)}
        onAdd={handleAddStopToTrip}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 bg-[#0F172A] text-white text-xs font-medium px-4 py-2.5 rounded-lg shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  if (!HAS_MAPS_KEY) {
    return <AppShell />;
  }

  return (
    <APIProvider
      apiKey={MAPS_API_KEY}
      libraries={['places', 'marker', 'routes']}
      language="en"
      region="US"
    >
      <AppShell />
    </APIProvider>
  );
}
