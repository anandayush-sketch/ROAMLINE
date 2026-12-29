import { useCallback, useId, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { Search, Loader2, X, MapPin } from 'lucide-react';
import { useAutocompleteSuggestions } from '../hooks/useAutocompleteSuggestions';
import type { LatLngPoint } from '../types';

interface PlaceSearchInputProps {
  label?: string;
  placeholder?: string;
  initialValue?: string;
  locationBiasCenter?: LatLngPoint | null;
  onSelect: (result: { name: string; address: string; location: LatLngPoint; placeId: string }) => void;
  className?: string;
}

export function PlaceSearchInput({
  label,
  placeholder = 'Search a city, landmark, or destination',
  initialValue = '',
  locationBiasCenter,
  onSelect,
  className = '',
}: PlaceSearchInputProps) {
  const inputId = useId();
  const placesLib = useMapsLibrary('places');
  const [value, setValue] = useState(initialValue);
  const [open, setOpen] = useState(false);
  const [fetchingPlace, setFetchingPlace] = useState(false);

  const { suggestions, isLoading, error, retry, resetSession } = useAutocompleteSuggestions(
    value,
    locationBiasCenter
  );

  const handleChoose = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;
      const prediction = suggestion.placePrediction;
      const place = prediction.toPlace();
      setFetchingPlace(true);
      try {
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location'],
        });
        const loc = place.location;
        if (loc) {
          const name = place.displayName || prediction.mainText?.text || prediction.text.text;
          const address = place.formattedAddress || prediction.text.text;
          setValue(name);
          setOpen(false);
          resetSession();
          onSelect({
            name,
            address,
            location: { lat: loc.lat(), lng: loc.lng() },
            placeId: place.id,
          });
        }
      } catch (err: unknown) {
        const msg = String(err);
        if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
      } finally {
        setFetchingPlace(false);
      }
    },
    [placesLib, onSelect, resetSession]
  );

  const showDropdown = open && (suggestions.length > 0 || error !== null);

  return (
    <div className={`relative ${className}`}>
      {label && (
        <label htmlFor={inputId} className="block text-xs font-medium text-[#526071] mb-1.5">
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        <Search
          className="w-4 h-4 text-[#526071] absolute left-3 pointer-events-none"
          aria-hidden="true"
        />
        <input
          id={inputId}
          type="text"
          value={value}
          onFocus={() => setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 180)}
          onChange={(e) => {
            setValue(e.target.value);
            setOpen(true);
          }}
          placeholder={placeholder}
          autoComplete="off"
          className="w-full h-10 pl-9 pr-9 rounded-lg border border-[#E5E7EB] bg-white text-sm text-[#0F172A] placeholder:text-[#7B8794] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/15 transition-colors"
        />
        {(isLoading || fetchingPlace) && (
          <Loader2
            className="w-4 h-4 text-[#0F766E] animate-spin absolute right-3"
            aria-label="Searching places"
          />
        )}
        {!isLoading && !fetchingPlace && value && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setValue('');
              resetSession();
            }}
            className="absolute right-2.5 p-1 text-[#526071] hover:text-[#0F172A] rounded"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {showDropdown && (
        <div
          role="listbox"
          aria-label="Destination suggestions"
          className="absolute left-0 right-0 mt-1.5 bg-white border border-[#E5E7EB] rounded-lg shadow-lg z-40 max-h-72 overflow-y-auto py-1"
        >
          {error && (
            <div className="px-3 py-2.5 text-xs text-[#92400E] flex items-center justify-between gap-2">
              <span>Search suggestions unavailable.</span>
              <button
                type="button"
                onClick={retry}
                className="font-semibold underline hover:text-[#78350F] whitespace-nowrap"
              >
                Retry
              </button>
            </div>
          )}
          {suggestions.map((s) => {
            const pred = s.placePrediction;
            if (!pred) return null;
            return (
              <button
                key={pred.placeId || pred.text.text}
                type="button"
                role="option"
                aria-selected="false"
                onMouseDown={(e) => {
                  e.preventDefault();
                  void handleChoose(s);
                }}
                className="w-full text-left px-3 py-2.5 hover:bg-[#F7F8FA] flex items-start gap-2.5 transition-colors"
              >
                <MapPin className="w-4 h-4 text-[#0F766E] shrink-0 mt-0.5" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#0F172A] truncate">
                    {pred.mainText?.text ?? pred.text.text}
                  </div>
                  {pred.secondaryText?.text && (
                    <div className="text-xs text-[#526071] truncate">{pred.secondaryText.text}</div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
