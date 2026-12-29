import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  APILoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  CalendarPlus,
  CloudSun,
  Compass,
  Loader2,
  LocateFixed,
  MapPin,
  Navigation,
  Search,
  Star,
  AlertCircle,
} from 'lucide-react';
import type {
  LatLngPoint,
  PlaceCategory,
  PlaceDetails,
  PlaceSummary,
  RouteSummary,
  SortMode,
  TempUnit,
  TravelModeKey,
  WeatherResponse,
} from '../types';
import {
  calculateHaversineKm,
  formatDistance,
  formatTemperature,
  sortAndFilterPlaces,
} from '../utils/planner';
import { PlaceSearchInput } from './PlaceSearchInput';
import { PlaceDetailPanel } from './PlaceDetailPanel';
import { RouteLayer } from './RouteLayer';

interface ExploreViewProps {
  origin: LatLngPoint;
  originLabel: string;
  onOriginChange: (point: LatLngPoint, label: string) => void;
  weather: WeatherResponse | null;
  tempUnit: TempUnit;
  onOpenWeather: () => void;
  onRequestAddPlace: (place: PlaceSummary) => void;
  hasMapsKey: boolean;
}

const CATEGORIES: Array<{ key: PlaceCategory; label: string; types: string[] }> = [
  { key: 'all', label: 'All Sites', types: ['tourist_attraction', 'museum', 'park', 'historical_landmark', 'art_gallery'] },
  { key: 'tourist_attraction', label: 'Attractions', types: ['tourist_attraction', 'historical_landmark'] },
  { key: 'park', label: 'Parks', types: ['park', 'national_park', 'botanical_garden'] },
  { key: 'museum', label: 'Museums', types: ['museum', 'art_gallery'] },
  { key: 'scenic', label: 'Viewpoints', types: ['observation_deck', 'scenic_spot', 'vista_point'] },
  { key: 'restaurant', label: 'Dining', types: ['restaurant', 'cafe'] },
];

const RADIUS_OPTIONS = [
  { meters: 2000, label: '2 km' },
  { meters: 5000, label: '5 km' },
  { meters: 10000, label: '10 km' },
  { meters: 25000, label: '25 km' },
];

function MapViewportSync({ center }: { center: LatLngPoint }) {
  const map = useMap();
  const prevKeyRef = useRef('');
  const key = `${center.lat.toFixed(4)},${center.lng.toFixed(4)}`;

  useEffect(() => {
    if (!map || prevKeyRef.current === key) return;
    prevKeyRef.current = key;
    map.panTo(center);
  }, [map, center, key]);

  return null;
}

function PlaceMarker({
  place,
  isSelected,
  isNearest,
  onSelect,
}: {
  place: PlaceSummary;
  isSelected: boolean;
  isNearest: boolean;
  onSelect: (place: PlaceSummary, marker: google.maps.marker.AdvancedMarkerElement | null) => void;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <AdvancedMarker
      ref={markerRef}
      position={place.location}
      title={place.name}
      zIndex={isSelected ? 30 : isNearest ? 20 : 10}
      onClick={() => onSelect(place, marker)}
    >
      <Pin
        background={isSelected ? '#0F172A' : isNearest ? '#0F766E' : '#FFFFFF'}
        borderColor={isSelected ? '#0F172A' : '#0F766E'}
        glyphColor={isSelected || isNearest ? '#FFFFFF' : '#0F766E'}
        scale={isSelected ? 1.25 : isNearest ? 1.1 : 0.95}
      />
    </AdvancedMarker>
  );
}

export function ExploreView({
  origin,
  originLabel,
  onOriginChange,
  weather,
  tempUnit,
  onOpenWeather,
  onRequestAddPlace,
  hasMapsKey,
}: ExploreViewProps) {
  const placesLib = useMapsLibrary('places');
  const apiStatus = useApiLoadingStatus();

  const [category, setCategory] = useState<PlaceCategory>('all');
  const [radiusMeters, setRadiusMeters] = useState<number>(5000);
  const [sortBy, setSortBy] = useState<SortMode>('rating');
  const [listFilter, setListFilter] = useState('');

  const [places, setPlaces] = useState<PlaceSummary[]>([]);
  const [loadingPlaces, setLoadingPlaces] = useState(false);
  const [placesError, setPlacesError] = useState<string | null>(null);
  const [searchTick, setSearchTick] = useState(0);

  const [selectedPlace, setSelectedPlace] = useState<PlaceDetails | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [infoAnchor, setInfoAnchor] = useState<google.maps.marker.AdvancedMarkerElement | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [failedThumbnails, setFailedThumbnails] = useState<Record<string, boolean>>({});

  const [routeActive, setRouteActive] = useState(false);
  const [travelMode, setTravelMode] = useState<TravelModeKey>('DRIVING');
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);

  const [locating, setLocating] = useState(false);
  const [geoNotice, setGeoNotice] = useState<string | null>(null);

  const lastSearchKeyRef = useRef<string | null>(null);
  const originKey = `${origin.lat.toFixed(4)},${origin.lng.toFixed(4)}`;

  const handleUseMyLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setGeoNotice('Geolocation is not supported by your browser.');
      return;
    }
    setLocating(true);
    setGeoNotice(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setRouteActive(false);
        setSelectedPlace(null);
        setInfoOpen(false);
        onOriginChange(
          { lat: pos.coords.latitude, lng: pos.coords.longitude },
          'Current Location'
        );
      },
      () => {
        setLocating(false);
        setGeoNotice('Location access was denied. Search a city or landmark instead.');
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  }, [onOriginChange]);

  useEffect(() => {
    if (!placesLib) return;

    const searchKey = `${originKey}:${category}:${radiusMeters}:${sortBy}:${searchTick}`;
    if (lastSearchKeyRef.current === searchKey) return;
    lastSearchKeyRef.current = searchKey;

    let cancelled = false;
    setLoadingPlaces(true);
    setPlacesError(null);

    const catConfig = CATEGORIES.find((c) => c.key === category) ?? CATEGORIES[0];
    const { Place, SearchNearbyRankPreference } = placesLib;

    const runSearch = async (): Promise<google.maps.places.Place[]> => {
      if (category === 'scenic') {
        const res = await Place.searchByText({
          textQuery: 'scenic viewpoints and overlooks',
          locationBias: { center: origin, radius: radiusMeters },
          maxResultCount: 15,
          fields: [
            'id',
            'displayName',
            'location',
            'formattedAddress',
            'rating',
            'userRatingCount',
            'primaryTypeDisplayName',
            'photos',
            'googleMapsURI',
            'businessStatus',
          ],
        });
        return res.places ?? [];
      }

      const res = await Place.searchNearby({
        fields: [
          'id',
          'displayName',
          'location',
          'formattedAddress',
          'rating',
          'userRatingCount',
          'primaryTypeDisplayName',
          'photos',
          'googleMapsURI',
          'businessStatus',
        ],
        locationRestriction: {
          center: origin,
          radius: radiusMeters,
        },
        includedPrimaryTypes: catConfig.types,
        maxResultCount: 18,
        language: 'en-US',
        region: 'US',
        rankPreference:
          sortBy === 'distance'
            ? SearchNearbyRankPreference.DISTANCE
            : SearchNearbyRankPreference.POPULARITY,
      });
      return res.places ?? [];
    };

    runSearch()
      .then((rawPlaces) => {
        if (cancelled) return;
        const mapped: PlaceSummary[] = rawPlaces
          .filter((p) => Boolean(p.location))
          .map((p) => {
            const loc = { lat: p.location!.lat(), lng: p.location!.lng() };
            let photoUrl: string | undefined;
            if (p.photos && p.photos.length > 0) {
              try {
                photoUrl = p.photos[0].getURI({ maxWidth: 480, maxHeight: 320 });
              } catch {
                photoUrl = undefined;
              }
            }
            return {
              id: p.id,
              name: p.displayName || 'Unnamed Site',
              address: p.formattedAddress || '',
              location: loc,
              distanceKm: calculateHaversineKm(origin, loc),
              rating: typeof p.rating === 'number' ? p.rating : undefined,
              userRatingCount:
                typeof p.userRatingCount === 'number' ? p.userRatingCount : undefined,
              primaryTypeLabel: p.primaryTypeDisplayName || undefined,
              photoUrl,
              googleMapsUri: p.googleMapsURI || undefined,
              businessStatus: p.businessStatus || undefined,
            };
          });

        const wellReviewed = mapped.filter((p) => (p.userRatingCount ?? 0) >= 15);
        setPlaces(wellReviewed.length >= 4 ? wellReviewed : mapped);
        setLoadingPlaces(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const msg = String(err);
        if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429') || msg.includes('OVER_QUERY_LIMIT')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setPlaces([]);
        setPlacesError('Unable to load nearby places from Google Maps right now.');
        setLoadingPlaces(false);
      });

    return () => {
      cancelled = true;
    };
  }, [placesLib, originKey, category, radiusMeters, sortBy, searchTick]);

  const visiblePlaces = useMemo(
    () => sortAndFilterPlaces(places, listFilter, sortBy),
    [places, listFilter, sortBy]
  );

  const nearestPlace = useMemo(() => {
    if (places.length === 0) return null;
    return [...places].sort((a, b) => a.distanceKm - b.distanceKm)[0];
  }, [places]);

  const handleSelectPlace = useCallback(
    async (summary: PlaceSummary, marker?: google.maps.marker.AdvancedMarkerElement | null) => {
      setRouteActive(false);
      setRouteSummary(null);
      setRouteError(null);
      if (marker) {
        setInfoAnchor(marker);
        setInfoOpen(true);
      } else {
        setInfoAnchor(null);
        setInfoOpen(false);
      }

      setSelectedPlace({
        ...summary,
        reviews: [],
        photos: summary.photoUrl ? [summary.photoUrl] : [],
        weekdayDescriptions: [],
      });

      if (!placesLib) return;
      setLoadingDetails(true);
      try {
        const placeObj = new placesLib.Place({ id: summary.id });
        await placeObj.fetchFields({
          fields: [
            'displayName',
            'formattedAddress',
            'location',
            'rating',
            'userRatingCount',
            'reviews',
            'photos',
            'regularOpeningHours',
            'websiteURI',
            'nationalPhoneNumber',
            'googleMapsURI',
            'editorialSummary',
          ],
        });

        const photos: string[] = [];
        (placeObj.photos ?? []).slice(0, 4).forEach((photo) => {
          try {
            photos.push(photo.getURI({ maxWidth: 800, maxHeight: 500 }));
          } catch {
            // Skip malformed photo entry.
          }
        });

        const reviews = (placeObj.reviews ?? []).map((r) => ({
          authorName: r.authorAttribution?.displayName || 'Google Reviewer',
          authorUri: r.authorAttribution?.uri || undefined,
          authorPhotoUri: r.authorAttribution?.photoURI || undefined,
          rating: typeof r.rating === 'number' ? r.rating : 0,
          relativeTime: r.relativePublishTimeDescription || '',
          text: r.text || '',
        }));

        let openNow: boolean | null = null;
        try {
          if (typeof placeObj.isOpen === 'function') {
            openNow = (await placeObj.isOpen()) ?? null;
          }
        } catch {
          openNow = null;
        }

        setSelectedPlace({
          ...summary,
          name: placeObj.displayName || summary.name,
          address: placeObj.formattedAddress || summary.address,
          rating: typeof placeObj.rating === 'number' ? placeObj.rating : summary.rating,
          userRatingCount:
            typeof placeObj.userRatingCount === 'number'
              ? placeObj.userRatingCount
              : summary.userRatingCount,
          websiteUri: placeObj.websiteURI || undefined,
          phoneNumber: placeObj.nationalPhoneNumber || undefined,
          googleMapsUri: placeObj.googleMapsURI || summary.googleMapsUri,
          editorialSummary: placeObj.editorialSummary || undefined,
          weekdayDescriptions: placeObj.regularOpeningHours?.weekdayDescriptions ?? [],
          openNow,
          photos: photos.length > 0 ? photos : summary.photoUrl ? [summary.photoUrl] : [],
          reviews,
        });
      } catch (err: unknown) {
        const msg = String(err);
        if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
      } finally {
        setLoadingDetails(false);
      }
    },
    [placesLib]
  );

  const mapsUnavailable =
    !hasMapsKey ||
    apiStatus === APILoadingStatus.FAILED ||
    apiStatus === APILoadingStatus.AUTH_FAILURE;

  const isBusy = loadingPlaces || (hasMapsKey && !placesLib && !mapsUnavailable);

  return (
    <div className="flex flex-col lg:flex-row lg:h-[calc(100vh-61px)] w-full overflow-hidden">
      <aside
        className="w-full lg:w-[448px] lg:shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-[#E5E7EB] flex flex-col lg:h-full overflow-hidden"
        aria-label="Nearby sites and details"
      >
        {selectedPlace ? (
          <PlaceDetailPanel
            details={selectedPlace}
            loading={loadingDetails}
            onBack={() => {
              setSelectedPlace(null);
              setRouteActive(false);
              setInfoOpen(false);
            }}
            onAddToTrip={() => onRequestAddPlace(selectedPlace)}
            routeActive={routeActive}
            routeLoading={routeLoading}
            routeError={routeError}
            routeSummary={routeSummary}
            travelMode={travelMode}
            onTravelModeChange={setTravelMode}
            onToggleRoute={() => setRouteActive((v) => !v)}
          />
        ) : (
          <div className="flex flex-col h-full">
            <div className="p-5 pb-4 border-b border-[#E5E7EB] space-y-3.5 shrink-0">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h1 className="font-display text-xl font-bold tracking-tight text-[#0F172A]">
                    Explore Nearby
                  </h1>
                  <p className="text-xs text-[#526071] truncate mt-0.5">
                    Near {originLabel}
                  </p>
                </div>
                {weather && (
                  <button
                    type="button"
                    onClick={onOpenWeather}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F172A] hover:text-[#0F766E] px-2.5 py-1.5 rounded-lg border border-[#E5E7EB] bg-[#F7F8FA] transition-colors shrink-0 whitespace-nowrap tabular-nums"
                  >
                    <CloudSun className="w-3.5 h-3.5 text-[#B45309]" aria-hidden="true" />
                    <span>{formatTemperature(weather.current.tempC, tempUnit)}</span>
                    <span className="text-[#526071] hidden sm:inline">· {weather.current.conditionText}</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <PlaceSearchInput
                  placeholder="Search a destination or city"
                  locationBiasCenter={origin}
                  onSelect={(res) => {
                    setRouteActive(false);
                    setSelectedPlace(null);
                    setInfoOpen(false);
                    onOriginChange(res.location, res.name);
                  }}
                  className="flex-1 min-w-0"
                />
                <button
                  type="button"
                  onClick={handleUseMyLocation}
                  disabled={locating}
                  aria-label="Use my current location"
                  title="Use my current location"
                  className="h-10 w-10 shrink-0 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F7F8FA] text-[#0F766E] flex items-center justify-center transition-colors disabled:opacity-60"
                >
                  {locating ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <LocateFixed className="w-4 h-4" />
                  )}
                </button>
              </div>

              {geoNotice && (
                <p className="text-xs text-[#92400E]" role="status">
                  {geoNotice}
                </p>
              )}

              <div
                className="flex items-center gap-1 overflow-x-auto pb-0.5 -mx-1 px-1"
                role="tablist"
                aria-label="Site categories"
              >
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat.key}
                    type="button"
                    role="tab"
                    aria-selected={category === cat.key}
                    onClick={() => setCategory(cat.key)}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      category === cat.key
                        ? 'bg-[#0F766E] text-white'
                        : 'text-[#526071] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between gap-3 pt-0.5">
                <div className="flex items-center gap-1 bg-[#F1F5F9] p-0.5 rounded-md" role="group" aria-label="Sort results">
                  <button
                    type="button"
                    onClick={() => setSortBy('distance')}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                      sortBy === 'distance' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-[#526071]'
                    }`}
                  >
                    Nearest
                  </button>
                  <button
                    type="button"
                    onClick={() => setSortBy('rating')}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                      sortBy === 'rating' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-[#526071]'
                    }`}
                  >
                    Top Rated
                  </button>
                </div>

                <label className="flex items-center gap-1.5 text-xs text-[#526071] whitespace-nowrap">
                  <span>Radius</span>
                  <select
                    value={radiusMeters}
                    onChange={(e) => setRadiusMeters(Number(e.target.value))}
                    aria-label="Search radius"
                    className="rounded-md border border-[#E5E7EB] bg-white px-2 py-1 text-xs font-medium text-[#0F172A] tabular-nums"
                  >
                    {RADIUS_OPTIONS.map((r) => (
                      <option key={r.meters} value={r.meters}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            <div className="overflow-y-auto flex-1">
              {nearestPlace && !loadingPlaces && (
                <div className="px-5 py-3.5 bg-[#F0FDFA] border-b border-[#CCFBF1]">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#0F766E] font-medium">
                    <span className="inline-flex items-center gap-1">
                      <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                      Nearest site to {originLabel}
                    </span>
                    <span className="font-mono tabular-nums">
                      {formatDistance(nearestPlace.distanceKm)}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => void handleSelectPlace(nearestPlace)}
                      className="text-left font-display text-base font-semibold text-[#0F172A] hover:text-[#0F766E] truncate"
                    >
                      {nearestPlace.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void handleSelectPlace(nearestPlace).then(() => setRouteActive(true));
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#0F766E] hover:text-[#115E59] whitespace-nowrap shrink-0"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      Route
                    </button>
                  </div>
                </div>
              )}

              {places.length > 4 && (
                <div className="px-5 py-2.5 border-b border-[#E5E7EB]">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#526071] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                    <input
                      type="text"
                      value={listFilter}
                      onChange={(e) => setListFilter(e.target.value)}
                      placeholder="Filter these results..."
                      aria-label="Filter nearby results"
                      className="w-full h-8 pl-8 pr-3 rounded-md bg-[#F7F8FA] border border-[#E5E7EB] text-xs text-[#0F172A] placeholder:text-[#7B8794]"
                    />
                  </div>
                </div>
              )}

              {isBusy && (
                <div className="p-5 space-y-4" aria-label="Loading nearby places">
                  {[1, 2, 3, 4].map((n) => (
                    <div key={n} className="flex gap-3 animate-pulse">
                      <div className="w-20 h-20 rounded-lg bg-[#E5E7EB] shrink-0" />
                      <div className="flex-1 space-y-2 py-1">
                        <div className="h-4 bg-[#E5E7EB] rounded w-3/4" />
                        <div className="h-3 bg-[#E5E7EB] rounded w-1/2" />
                        <div className="h-3 bg-[#E5E7EB] rounded w-2/3" />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {!isBusy && placesError && (
                <div className="p-6 text-center space-y-3">
                  <AlertCircle className="w-6 h-6 text-[#991B1B] mx-auto" aria-hidden="true" />
                  <p className="text-sm text-[#334155]">{placesError}</p>
                  <button
                    type="button"
                    onClick={() => {
                      lastSearchKeyRef.current = null;
                      setSearchTick((t) => t + 1);
                    }}
                    className="px-4 py-2 rounded-lg bg-[#0F766E] text-white text-xs font-medium hover:bg-[#115E59]"
                  >
                    Try Again
                  </button>
                </div>
              )}

              {!isBusy && !placesError && visiblePlaces.length === 0 && (
                <div className="p-8 text-center space-y-2">
                  <MapPin className="w-6 h-6 text-[#526071] mx-auto opacity-60" aria-hidden="true" />
                  <p className="text-sm font-medium text-[#0F172A]">No sites found in this range</p>
                  <p className="text-xs text-[#526071]">
                    Try expanding the radius or switching to All Sites.
                  </p>
                </div>
              )}

              {!isBusy && !placesError && visiblePlaces.length > 0 && (
                <ul className="divide-y divide-[#E5E7EB]" data-testid="nearby-places-list">
                  {visiblePlaces.map((place) => {
                    const showImg = place.photoUrl && !failedThumbnails[place.photoUrl];
                    return (
                      <li key={place.id} className="p-4 px-5 hover:bg-[#F7F8FA] transition-colors">
                        <div className="flex gap-3.5 items-start">
                          <button
                            type="button"
                            onClick={() => void handleSelectPlace(place)}
                            className="w-20 h-20 rounded-lg overflow-hidden bg-[#EEF2F6] shrink-0 flex items-center justify-center focus-visible:outline-[#0F766E]"
                            aria-label={`Inspect ${place.name}`}
                          >
                            {showImg ? (
                              <img
                                src={place.photoUrl}
                                alt={place.name}
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setFailedThumbnails((prev) => ({
                                    ...prev,
                                    [place.photoUrl!]: true,
                                  }))
                                }
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <MapPin className="w-5 h-5 text-[#526071] opacity-60" aria-hidden="true" />
                            )}
                          </button>

                          <div className="flex-1 min-w-0">
                            <button
                              type="button"
                              onClick={() => void handleSelectPlace(place)}
                              className="text-left block w-full"
                            >
                              <h2 className="font-display text-sm font-semibold text-[#0F172A] hover:text-[#0F766E] truncate">
                                {place.name}
                              </h2>
                            </button>

                            <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[#526071] tabular-nums">
                              {typeof place.rating === 'number' && (
                                <>
                                  <span className="inline-flex items-center gap-0.5 font-medium text-[#0F172A]">
                                    <Star
                                      className="w-3 h-3 fill-[#B45309] text-[#B45309]"
                                      aria-hidden="true"
                                    />
                                    {place.rating.toFixed(1)}
                                  </span>
                                  {place.userRatingCount ? (
                                    <span>({place.userRatingCount.toLocaleString()})</span>
                                  ) : null}
                                  <span aria-hidden="true">·</span>
                                </>
                              )}
                              <span className="font-mono text-[#0F766E] font-medium">
                                {formatDistance(place.distanceKm)}
                              </span>
                              {place.primaryTypeLabel && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="truncate">{place.primaryTypeLabel}</span>
                                </>
                              )}
                            </div>

                            {place.address && (
                              <p className="mt-1 text-xs text-[#526071] truncate">
                                {place.address}
                              </p>
                            )}

                            <div className="mt-2.5 flex items-center gap-3 text-xs font-medium">
                              <button
                                type="button"
                                onClick={() => void handleSelectPlace(place)}
                                className="text-[#0F172A] hover:text-[#0F766E] underline underline-offset-2 whitespace-nowrap"
                              >
                                Reviews &amp; info
                              </button>
                              <button
                                type="button"
                                onClick={() => onRequestAddPlace(place)}
                                className="inline-flex items-center gap-1 text-[#0F766E] hover:text-[#115E59] whitespace-nowrap"
                              >
                                <CalendarPlus className="w-3.5 h-3.5" aria-hidden="true" />
                                Add to Trip
                              </button>
                            </div>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        )}
      </aside>

      <section className="flex-1 min-h-[420px] lg:min-h-0 relative bg-[#EEF2F6]" aria-label="Interactive Google Map">
        {mapsUnavailable ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-8 text-center">
            <MapPin className="w-10 h-10 text-[#0F766E] mb-3 opacity-80" aria-hidden="true" />
            <h2 className="font-display text-xl font-bold text-[#0F172A]">
              Google Maps could not be initialized
            </h2>
            <p className="mt-2 text-sm text-[#526071] max-w-md">
              Check that <code className="font-mono text-xs">VITE_GOOGLE_MAPS_API_KEY</code> is
              configured and allowed for this domain, then refresh the page.
            </p>
          </div>
        ) : (
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={origin}
            defaultZoom={13}
            gestureHandling="greedy"
            mapTypeControl={false}
            streetViewControl={false}
            fullscreenControl={true}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            className="w-full h-full"
          >
            <MapViewportSync center={origin} />

            <AdvancedMarker position={origin} title={originLabel} zIndex={40}>
              <div
                className="w-4 h-4 rounded-full bg-[#0F766E] border-[3px] border-white shadow-md"
                aria-label="Selected starting location"
              />
            </AdvancedMarker>

            {visiblePlaces.map((place) => (
              <PlaceMarker
                key={place.id}
                place={place}
                isSelected={selectedPlace?.id === place.id}
                isNearest={nearestPlace?.id === place.id}
                onSelect={(p, marker) => void handleSelectPlace(p, marker)}
              />
            ))}

            {infoOpen && selectedPlace && infoAnchor && (
              <InfoWindow
                anchor={infoAnchor}
                maxWidth={260}
                onCloseClick={() => setInfoOpen(false)}
              >
                <div className="space-y-1.5 text-[#0F172A]">
                  <div className="font-semibold text-sm leading-snug">{selectedPlace.name}</div>
                  <div className="text-xs text-[#526071] tabular-nums">
                    {formatDistance(selectedPlace.distanceKm)} away
                    {typeof selectedPlace.rating === 'number'
                      ? ` · ${selectedPlace.rating.toFixed(1)} ★`
                      : ''}
                  </div>
                  <button
                    type="button"
                    onClick={() => onRequestAddPlace(selectedPlace)}
                    className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] hover:underline"
                  >
                    Add to itinerary
                  </button>
                </div>
              </InfoWindow>
            )}

            {routeActive && selectedPlace && (
              <RouteLayer
                origin={origin}
                destination={selectedPlace.location}
                travelMode={travelMode}
                onSummary={setRouteSummary}
                onLoadingChange={setRouteLoading}
                onError={setRouteError}
              />
            )}
          </GoogleMap>
        )}
      </section>
    </div>
  );
}
