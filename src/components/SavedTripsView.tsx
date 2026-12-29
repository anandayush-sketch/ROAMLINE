import { Calendar, Copy, MapPin, Plus, Trash2, Users } from 'lucide-react';
import type { TripPlan } from '../types';
import {
  calculateTripBudget,
  formatCurrency,
  formatShortDate,
  generateDayDates,
} from '../utils/planner';

interface SavedTripsViewProps {
  trips: TripPlan[];
  activeTripId: string;
  onOpenTrip: (id: string) => void;
  onCreateTrip: () => void;
  onDuplicateTrip: (id: string) => void;
  onDeleteTrip: (id: string) => void;
}

export function SavedTripsView({
  trips,
  activeTripId,
  onOpenTrip,
  onCreateTrip,
  onDuplicateTrip,
  onDeleteTrip,
}: SavedTripsViewProps) {
  return (
    <main className="max-w-[1160px] mx-auto px-5 md:px-8 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E5E7EB] pb-6">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#0F172A]">
            Saved Trips
          </h1>
          <p className="text-sm text-[#526071] mt-1">
            All vacation plans are saved directly in your browser for instant offline access.
          </p>
        </div>
        <button
          type="button"
          onClick={onCreateTrip}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          New Trip
        </button>
      </div>

      {trips.length === 0 ? (
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-12 text-center space-y-3">
          <Calendar className="w-8 h-8 text-[#526071] mx-auto opacity-60" aria-hidden="true" />
          <h2 className="font-display text-lg font-semibold text-[#0F172A]">No trips saved yet</h2>
          <p className="text-sm text-[#526071]">Create your first vacation plan to start organizing stops.</p>
          <button
            type="button"
            onClick={onCreateTrip}
            className="mt-2 px-4 py-2 rounded-lg bg-[#0F766E] text-white text-sm font-medium hover:bg-[#115E59]"
          >
            Create Trip
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {trips.map((trip) => {
            const dates = generateDayDates(trip.startDate, trip.endDate);
            const budget = calculateTripBudget(trip);
            const isActive = trip.id === activeTripId;

            return (
              <article
                key={trip.id}
                className={`bg-white border rounded-xl p-5 flex flex-col justify-between gap-4 transition-colors ${
                  isActive ? 'border-[#0F766E]' : 'border-[#E5E7EB] hover:border-[#CBD5E1]'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-display text-lg font-semibold text-[#0F172A] leading-snug">
                      {trip.name}
                    </h2>
                    {isActive && (
                      <span className="text-xs font-medium text-[#0F766E] whitespace-nowrap shrink-0">
                        Active
                      </span>
                    )}
                  </div>

                  <div className="space-y-1 text-xs text-[#526071]">
                    <div className="flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{trip.destination}</span>
                    </div>
                    <div className="flex items-center gap-1.5 tabular-nums">
                      <Calendar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        {formatShortDate(trip.startDate)} – {formatShortDate(trip.endDate)} ·{' '}
                        {dates.length} day{dates.length === 1 ? '' : 's'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 tabular-nums">
                      <Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        {trip.travelers} traveler{trip.travelers === 1 ? '' : 's'} ·{' '}
                        {trip.stops.length} stop{trip.stops.length === 1 ? '' : 's'}
                      </span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[#E5E7EB] tabular-nums">
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-[#526071]">Planned spend</span>
                      <span className="font-mono font-medium text-[#0F172A]">
                        {formatCurrency(budget.totalPlanned)} / {formatCurrency(trip.budget)}
                      </span>
                    </div>
                    <div className="h-1.5 bg-[#F1F5F9] rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all ${
                          budget.isOverBudget ? 'bg-[#DC2626]' : 'bg-[#0F766E]'
                        }`}
                        style={{ width: `${Math.min(100, budget.percentUsed)}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => onOpenTrip(trip.id)}
                    className="flex-1 px-3 py-2 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-medium transition-colors"
                  >
                    Open Itinerary
                  </button>
                  <button
                    type="button"
                    onClick={() => onDuplicateTrip(trip.id)}
                    aria-label={`Duplicate "${trip.name}"`}
                    title="Duplicate trip"
                    className="p-2 rounded-lg border border-[#E5E7EB] text-[#526071] hover:text-[#0F172A] hover:bg-[#F7F8FA]"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTrip(trip.id)}
                    aria-label={`Delete "${trip.name}"`}
                    title="Delete trip"
                    className="p-2 rounded-lg border border-[#E5E7EB] text-[#526071] hover:text-[#991B1B] hover:border-[#FECACA]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
