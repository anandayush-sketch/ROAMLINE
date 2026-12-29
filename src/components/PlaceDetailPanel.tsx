import { useState } from 'react';
import {
  ArrowLeft,
  CalendarPlus,
  ExternalLink,
  Globe,
  Loader2,
  MapPin,
  Navigation,
  Phone,
  Star,
  Clock,
  Image as ImageIcon,
} from 'lucide-react';
import type { PlaceDetails, RouteSummary, TravelModeKey } from '../types';
import { formatDistance, formatRouteDuration } from '../utils/planner';

interface PlaceDetailPanelProps {
  details: PlaceDetails;
  loading: boolean;
  onBack: () => void;
  onAddToTrip: () => void;
  routeActive: boolean;
  routeLoading: boolean;
  routeError: string | null;
  routeSummary: RouteSummary | null;
  travelMode: TravelModeKey;
  onTravelModeChange: (mode: TravelModeKey) => void;
  onToggleRoute: () => void;
}

const TRAVEL_MODES: Array<{ key: TravelModeKey; label: string }> = [
  { key: 'DRIVING', label: 'Drive' },
  { key: 'WALKING', label: 'Walk' },
  { key: 'TRANSIT', label: 'Transit' },
  { key: 'BICYCLING', label: 'Cycle' },
];

export function PlaceDetailPanel({
  details,
  loading,
  onBack,
  onAddToTrip,
  routeActive,
  routeLoading,
  routeError,
  routeSummary,
  travelMode,
  onTravelModeChange,
  onToggleRoute,
}: PlaceDetailPanelProps) {
  const [failedPhotos, setFailedPhotos] = useState<Record<string, boolean>>({});
  const [showHours, setShowHours] = useState(false);

  const visiblePhotos = details.photos.filter((url) => !failedPhotos[url]);

  return (
    <div className="flex flex-col h-full">
      <div className="px-5 py-3 border-b border-[#E5E7EB] flex items-center justify-between gap-2 bg-white shrink-0">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#526071] hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to nearby sites
        </button>
        {details.googleMapsUri && (
          <a
            href={details.googleMapsUri}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-[#0F766E] hover:text-[#115E59] whitespace-nowrap shrink-0"
          >
            Google Maps
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
      </div>

      <div className="overflow-y-auto flex-1">
        {visiblePhotos.length > 0 ? (
          <div className="grid grid-cols-1 gap-1 bg-[#E5E7EB]">
            <div className="aspect-[16/10] w-full bg-[#E5E7EB] overflow-hidden">
              <img
                src={visiblePhotos[0]}
                alt={details.name}
                referrerPolicy="no-referrer"
                onError={() => setFailedPhotos((prev) => ({ ...prev, [visiblePhotos[0]]: true }))}
                className="w-full h-full object-cover"
              />
            </div>
            {visiblePhotos.length > 1 && (
              <div className="grid grid-cols-2 gap-1">
                {visiblePhotos.slice(1, 3).map((url, idx) => (
                  <div key={url} className="aspect-[16/10] bg-[#E5E7EB] overflow-hidden">
                    <img
                      src={url}
                      alt={`${details.name} view ${idx + 2}`}
                      referrerPolicy="no-referrer"
                      onError={() => setFailedPhotos((prev) => ({ ...prev, [url]: true }))}
                      className="w-full h-full object-cover"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="aspect-[16/9] w-full bg-[#EEF2F6] flex flex-col items-center justify-center gap-2 text-[#526071]">
            <ImageIcon className="w-7 h-7 opacity-60" aria-hidden="true" />
            <span className="text-xs font-medium">No photo available</span>
          </div>
        )}

        <div className="p-5 space-y-5">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-[#0F172A] leading-tight">
              {details.name}
            </h2>
            <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#526071] tabular-nums">
              {details.primaryTypeLabel && <span>{details.primaryTypeLabel}</span>}
              {details.primaryTypeLabel && <span aria-hidden="true">·</span>}
              <span>{formatDistance(details.distanceKm)} away</span>
              {typeof details.rating === 'number' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-[#0F172A] font-medium">
                    <Star className="w-3.5 h-3.5 fill-[#B45309] text-[#B45309]" aria-hidden="true" />
                    {details.rating.toFixed(1)}
                    {details.userRatingCount ? ` (${details.userRatingCount.toLocaleString()})` : ''}
                  </span>
                </>
              )}
              {details.openNow !== null && details.openNow !== undefined && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className={details.openNow ? 'text-[#0F766E] font-medium' : 'text-[#991B1B] font-medium'}>
                    {details.openNow ? 'Open now' : 'Closed'}
                  </span>
                </>
              )}
            </div>
            {details.editorialSummary && (
              <p className="mt-3 text-sm leading-relaxed text-[#334155]">
                {details.editorialSummary}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onAddToTrip}
              className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-medium transition-colors whitespace-nowrap"
            >
              <CalendarPlus className="w-4 h-4" />
              Add to Trip
            </button>
            <button
              type="button"
              onClick={onToggleRoute}
              className={`flex-1 min-w-[130px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border text-sm font-medium transition-colors whitespace-nowrap ${
                routeActive
                  ? 'border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]'
                  : 'border-[#E5E7EB] bg-white text-[#0F172A] hover:bg-[#F7F8FA]'
              }`}
            >
              <Navigation className="w-4 h-4" />
              {routeActive ? 'Hide Route' : 'Show Route'}
            </button>
          </div>

          {routeActive && (
            <div className="border-t border-b border-[#E5E7EB] py-3.5 space-y-3">
              <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg" role="group" aria-label="Travel mode">
                {TRAVEL_MODES.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => onTravelModeChange(m.key)}
                    className={`flex-1 px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      travelMode === m.key
                        ? 'bg-white text-[#0F172A] shadow-sm'
                        : 'text-[#526071] hover:text-[#0F172A]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              {routeLoading && (
                <div className="flex items-center gap-2 text-xs text-[#526071]">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0F766E]" />
                  Calculating live route...
                </div>
              )}
              {routeError && <p className="text-xs text-[#991B1B]">{routeError}</p>}
              {routeSummary && !routeLoading && (
                <div className="flex items-baseline justify-between gap-4 tabular-nums">
                  <div>
                    <div className="text-xs text-[#526071]">Estimated travel time</div>
                    <div className="font-mono text-lg font-medium text-[#0F172A]">
                      {formatRouteDuration(routeSummary.durationMillis)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-[#526071]">Route distance</div>
                    <div className="font-mono text-lg font-medium text-[#0F172A]">
                      {formatDistance(routeSummary.distanceMeters / 1000)}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="space-y-2.5 text-sm border-t border-[#E5E7EB] pt-4">
            <div className="flex items-start gap-2.5 text-[#334155]">
              <MapPin className="w-4 h-4 text-[#526071] shrink-0 mt-0.5" aria-hidden="true" />
              <span>{details.address || 'Address unavailable'}</span>
            </div>
            {details.phoneNumber && (
              <div className="flex items-center gap-2.5 text-[#334155]">
                <Phone className="w-4 h-4 text-[#526071] shrink-0" aria-hidden="true" />
                <span className="tabular-nums">{details.phoneNumber}</span>
              </div>
            )}
            {details.websiteUri && (
              <div className="flex items-center gap-2.5">
                <Globe className="w-4 h-4 text-[#526071] shrink-0" aria-hidden="true" />
                <a
                  href={details.websiteUri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#0F766E] hover:underline truncate"
                >
                  {details.websiteUri.replace(/^https?:\/\/(www\.)?/, '')}
                </a>
              </div>
            )}
            {details.weekdayDescriptions.length > 0 && (
              <div>
                <button
                  type="button"
                  onClick={() => setShowHours((prev) => !prev)}
                  className="flex items-center gap-2.5 text-[#334155] hover:text-[#0F172A] text-sm font-medium"
                  aria-expanded={showHours}
                >
                  <Clock className="w-4 h-4 text-[#526071] shrink-0" aria-hidden="true" />
                  <span>{showHours ? 'Hide opening hours' : 'View opening hours'}</span>
                </button>
                {showHours && (
                  <ul className="mt-2 ml-6 space-y-1 text-xs text-[#526071] tabular-nums">
                    {details.weekdayDescriptions.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          <section className="border-t border-[#E5E7EB] pt-5" aria-label="Traveler reviews">
            <div className="flex items-baseline justify-between mb-3">
              <h3 className="font-display text-base font-semibold text-[#0F172A]">
                Traveler Reviews
              </h3>
              {loading && (
                <span className="inline-flex items-center gap-1.5 text-xs text-[#526071]">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Loading
                </span>
              )}
            </div>

            {!loading && details.reviews.length === 0 ? (
              <p className="text-sm text-[#526071]">
                No traveler reviews were returned by Google Maps for this site.
              </p>
            ) : (
              <div className="divide-y divide-[#E5E7EB]">
                {details.reviews.map((review, idx) => (
                  <article key={`${review.authorName}-${idx}`} className="py-4 first:pt-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {review.authorPhotoUri ? (
                          <img
                            src={review.authorPhotoUri}
                            alt={review.authorName}
                            referrerPolicy="no-referrer"
                            className="w-6 h-6 rounded-full object-cover shrink-0 bg-[#E5E7EB]"
                          />
                        ) : (
                          <div
                            className="w-6 h-6 rounded-full bg-[#E5E7EB] text-[#334155] text-[11px] font-semibold flex items-center justify-center shrink-0"
                            aria-hidden="true"
                          >
                            {review.authorName.slice(0, 1).toUpperCase()}
                          </div>
                        )}
                        {review.authorUri ? (
                          <a
                            href={review.authorUri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-sm font-medium text-[#0F172A] hover:text-[#0F766E] hover:underline truncate"
                          >
                            {review.authorName}
                          </a>
                        ) : (
                          <span className="text-sm font-medium text-[#0F172A] truncate">
                            {review.authorName}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-[#526071] shrink-0 tabular-nums">
                        <span className="inline-flex items-center gap-0.5 text-[#0F172A] font-medium">
                          <Star className="w-3 h-3 fill-[#B45309] text-[#B45309]" aria-hidden="true" />
                          {review.rating.toFixed(1)}
                        </span>
                        {review.relativeTime && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{review.relativeTime}</span>
                          </>
                        )}
                      </div>
                    </div>
                    {review.text && (
                      <p className="mt-2 text-sm leading-relaxed text-[#334155]">
                        {review.text}
                      </p>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
