import { FormEvent, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { ItineraryStop, LatLngPoint, PlaceSummary, StopCategory, TripPlan } from '../types';
import {
  formatShortDate,
  generateDayDates,
  mapPrimaryTypeToStopCategory,
} from '../utils/planner';
import { PlaceSearchInput } from './PlaceSearchInput';

interface CreateTripModalProps {
  open: boolean;
  defaultCenter: LatLngPoint;
  defaultDestination: string;
  onClose: () => void;
  onCreate: (trip: TripPlan) => void;
}

export function CreateTripModal({
  open,
  defaultCenter,
  defaultDestination,
  onClose,
  onCreate,
}: CreateTripModalProps) {
  const [name, setName] = useState('');
  const [destination, setDestination] = useState(defaultDestination);
  const [center, setCenter] = useState<LatLngPoint>(defaultCenter);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [travelers, setTravelers] = useState(2);
  const [budget, setBudget] = useState(1500);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const today = new Date();
    const s = new Date(today.getTime());
    s.setUTCDate(s.getUTCDate() + 14);
    const e = new Date(today.getTime());
    e.setUTCDate(e.getUTCDate() + 17);
    setName('');
    setDestination(defaultDestination);
    setCenter(defaultCenter);
    setStartDate(s.toISOString().slice(0, 10));
    setEndDate(e.toISOString().slice(0, 10));
    setTravelers(2);
    setBudget(1500);
    setError(null);
  }, [open, defaultDestination, defaultCenter.lat, defaultCenter.lng]);

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanDest = destination.trim();
    if (!cleanName) {
      setError('Please enter a trip name.');
      return;
    }
    if (!cleanDest) {
      setError('Please enter or select a destination.');
      return;
    }
    if (!startDate || !endDate || endDate < startDate) {
      setError('Please pick a valid start and end date.');
      return;
    }

    const nowIso = new Date().toISOString();
    onCreate({
      id: `trip-${Date.now()}`,
      name: cleanName,
      destination: cleanDest,
      destinationCenter: center,
      startDate,
      endDate,
      travelers: Math.max(1, Number(travelers) || 1),
      budget: Math.max(0, Number(budget) || 0),
      stops: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F172A]/45 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-trip-title"
    >
      <div className="bg-white rounded-xl border border-[#E5E7EB] w-full max-w-md shadow-xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E7EB]">
          <h2 id="create-trip-title" className="font-display text-lg font-bold text-[#0F172A]">
            Plan a New Trip
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1 text-[#526071] hover:text-[#0F172A] rounded"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <p className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2" role="alert">
              {error}
            </p>
          )}

          <div>
            <label htmlFor="new-trip-name" className="block text-xs font-medium text-[#526071] mb-1">
              Trip name
            </label>
            <input
              id="new-trip-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Kyoto Autumn Escape"
              className="w-full h-10 px-3 rounded-lg border border-[#E5E7EB] text-sm text-[#0F172A]"
            />
          </div>

          <PlaceSearchInput
            label="Destination"
            initialValue={destination}
            placeholder="Search a destination city"
            onSelect={(res) => {
              setDestination(res.name);
              setCenter(res.location);
            }}
          />

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="new-trip-start" className="block text-xs font-medium text-[#526071] mb-1">
                Start date
              </label>
              <input
                id="new-trip-start"
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  if (endDate && e.target.value > endDate) setEndDate(e.target.value);
                }}
                className="w-full h-10 px-3 rounded-lg border border-[#E5E7EB] text-sm text-[#0F172A] tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="new-trip-end" className="block text-xs font-medium text-[#526071] mb-1">
                End date
              </label>
              <input
                id="new-trip-end"
                type="date"
                value={endDate}
                min={startDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-[#E5E7EB] text-sm text-[#0F172A] tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="new-trip-travelers" className="block text-xs font-medium text-[#526071] mb-1">
                Travelers
              </label>
              <input
                id="new-trip-travelers"
                type="number"
                min={1}
                max={30}
                value={travelers}
                onChange={(e) => setTravelers(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-lg border border-[#E5E7EB] text-sm text-[#0F172A] tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="new-trip-budget" className="block text-xs font-medium text-[#526071] mb-1">
                Budget (USD)
              </label>
              <input
                id="new-trip-budget"
                type="number"
                min={0}
                step={50}
                value={budget}
                onChange={(e) => setBudget(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-lg border border-[#E5E7EB] text-sm text-[#0F172A] tabular-nums"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-[#E5E7EB] text-sm font-medium text-[#526071] hover:text-[#0F172A]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-sm font-medium text-white"
            >
              Create Trip
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface AddToTripModalProps {
  place: PlaceSummary | null;
  trips: TripPlan[];
  activeTripId: string;
  onClose: () => void;
  onAdd: (tripId: string, stop: ItineraryStop) => void;
}

export function AddToTripModal({
  place,
  trips,
  activeTripId,
  onClose,
  onAdd,
}: AddToTripModalProps) {
  const [tripId, setTripId] = useState(activeTripId);
  const [dayNumber, setDayNumber] = useState(1);
  const [startTime, setStartTime] = useState('10:00');
  const [durationMinutes, setDurationMinutes] = useState(90);
  const [cost, setCost] = useState(0);
  const [category, setCategory] = useState<StopCategory>('sightseeing');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!place) return;
    setTripId(activeTripId || trips[0]?.id || '');
    setDayNumber(1);
    setStartTime('10:00');
    setDurationMinutes(90);
    setCost(0);
    setCategory(mapPrimaryTypeToStopCategory(place.primaryTypeLabel));
    setNotes('');
  }, [place, activeTripId, trips]);

  if (!place) return null;

  const selectedTrip = trips.find((t) => t.id === tripId) ?? trips[0];
  const dayDates = selectedTrip
    ? generateDayDates(selectedTrip.startDate, selectedTrip.endDate)
    : [];

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!selectedTrip) return;

    onAdd(selectedTrip.id, {
      id: `stop-${Date.now()}`,
      placeId: place.id,
      title: place.name,
      address: place.address,
      location: place.location,
      dayNumber: Math.min(Math.max(1, dayNumber), Math.max(1, dayDates.length)),
      startTime,
      durationMinutes: Math.max(15, Number(durationMinutes) || 60),
      category,
      cost: Math.max(0, Number(cost) || 0),
      status: 'planned',
      notes: notes.trim(),
      googleMapsUri: place.googleMapsUri,
      rating: place.rating,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F172A]/45 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-stop-title"
    >
      <div className="bg-white rounded-xl border border-[#E5E7EB] w-full max-w-md shadow-xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E7EB]">
          <div className="min-w-0">
            <h2 id="add-stop-title" className="font-display text-lg font-bold text-[#0F172A]">
              Add to Itinerary
            </h2>
            <p className="text-xs text-[#526071] truncate">{place.name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1 text-[#526071] hover:text-[#0F172A] rounded"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="add-trip-select" className="block text-xs font-medium text-[#526071] mb-1">
                Trip
              </label>
              <select
                id="add-trip-select"
                value={selectedTrip?.id ?? ''}
                onChange={(e) => {
                  setTripId(e.target.value);
                  setDayNumber(1);
                }}
                className="w-full h-10 px-2.5 rounded-lg border border-[#E5E7EB] bg-white text-sm text-[#0F172A]"
              >
                {trips.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="add-day-select" className="block text-xs font-medium text-[#526071] mb-1">
                Day
              </label>
              <select
                id="add-day-select"
                value={dayNumber}
                onChange={(e) => setDayNumber(Number(e.target.value))}
                className="w-full h-10 px-2.5 rounded-lg border border-[#E5E7EB] bg-white text-sm text-[#0F172A] tabular-nums"
              >
                {dayDates.map((d, idx) => (
                  <option key={d} value={idx + 1}>
                    Day {idx + 1} · {formatShortDate(d)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="add-start-time" className="block text-xs font-medium text-[#526071] mb-1">
                Start time
              </label>
              <input
                id="add-start-time"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full h-10 px-2.5 rounded-lg border border-[#E5E7EB] text-sm text-[#0F172A] tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="add-duration" className="block text-xs font-medium text-[#526071] mb-1">
                Duration (m)
              </label>
              <input
                id="add-duration"
                type="number"
                min={15}
                step={15}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="w-full h-10 px-2.5 rounded-lg border border-[#E5E7EB] text-sm text-[#0F172A] tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="add-cost" className="block text-xs font-medium text-[#526071] mb-1">
                Est. Cost ($)
              </label>
              <input
                id="add-cost"
                type="number"
                min={0}
                step={5}
                value={cost}
                onChange={(e) => setCost(Number(e.target.value))}
                className="w-full h-10 px-2.5 rounded-lg border border-[#E5E7EB] text-sm text-[#0F172A] tabular-nums"
              />
            </div>
          </div>

          <div>
            <label htmlFor="add-category" className="block text-xs font-medium text-[#526071] mb-1">
              Category
            </label>
            <select
              id="add-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as StopCategory)}
              className="w-full h-10 px-2.5 rounded-lg border border-[#E5E7EB] bg-white text-sm text-[#0F172A]"
            >
              <option value="sightseeing">Sightseeing</option>
              <option value="nature">Parks &amp; Nature</option>
              <option value="museum">Museum &amp; Culture</option>
              <option value="food">Dining &amp; Cafe</option>
              <option value="activity">Activity</option>
              <option value="stay">Accommodation</option>
              <option value="transport">Transport</option>
            </select>
          </div>

          <div>
            <label htmlFor="add-notes" className="block text-xs font-medium text-[#526071] mb-1">
              Notes (optional)
            </label>
            <textarea
              id="add-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ticket reminders, meeting point, reservation code..."
              className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] text-sm text-[#0F172A] resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-[#E5E7EB] text-sm font-medium text-[#526071] hover:text-[#0F172A]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-sm font-medium text-white"
            >
              Save Stop
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
