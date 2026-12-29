import { FormEvent, useMemo, useState } from 'react';
import {
  AdvancedMarker,
  Map as GoogleMap,
} from '@vis.gl/react-google-maps';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Calendar,
  CheckCircle2,
  Compass,
  Download,
  ExternalLink,
  GripVertical,
  Map as MapIcon,
  Plus,
  Trash2,
  Clock,
  Pencil,
  Check,
  X,
} from 'lucide-react';
import type {
  ItineraryStop,
  RouteSummary,
  StopCategory,
  StopStatus,
  TempUnit,
  TravelModeKey,
  TripPlan,
  WeatherResponse,
} from '../types';
import {
  buildIcsCalendar,
  buildTripMarkdown,
  calculateDayDurationMinutes,
  calculateTripBudget,
  detectTimeConflicts,
  formatCurrency,
  formatDistance,
  formatDurationMinutes,
  formatRouteDuration,
  formatShortDate,
  formatTemperature,
  generateDayDates,
  moveStopToDay,
  reorderStopsWithinDay,
} from '../utils/planner';
import { RouteLayer } from './RouteLayer';

interface PlannerViewProps {
  trip: TripPlan;
  trips: TripPlan[];
  weather: WeatherResponse | null;
  tempUnit: TempUnit;
  hasMapsKey: boolean;
  onSelectTrip: (id: string) => void;
  onUpdateTrip: (updated: TripPlan) => void;
  onExploreDestination: () => void;
}

const STOP_CATEGORIES: Array<{ key: StopCategory; label: string }> = [
  { key: 'sightseeing', label: 'Sightseeing' },
  { key: 'nature', label: 'Nature' },
  { key: 'museum', label: 'Museum' },
  { key: 'food', label: 'Dining' },
  { key: 'activity', label: 'Activity' },
  { key: 'stay', label: 'Stay' },
  { key: 'transport', label: 'Transport' },
];

const STATUS_CYCLE: Record<StopStatus, StopStatus> = {
  planned: 'booked',
  booked: 'completed',
  completed: 'planned',
};

const STATUS_LABEL: Record<StopStatus, string> = {
  planned: 'Planned',
  booked: 'Booked',
  completed: 'Completed',
};

function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function PlannerView({
  trip,
  trips,
  weather,
  tempUnit,
  hasMapsKey,
  onSelectTrip,
  onUpdateTrip,
  onExploreDestination,
}: PlannerViewProps) {
  const dayDates = useMemo(
    () => generateDayDates(trip.startDate, trip.endDate),
    [trip.startDate, trip.endDate]
  );

  const [selectedDay, setSelectedDay] = useState<number>(1);
  const [showMap, setShowMap] = useState(false);
  const [travelMode, setTravelMode] = useState<TravelModeKey>('DRIVING');
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const [addingCustom, setAddingCustom] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newTime, setNewTime] = useState('09:30');
  const [newDuration, setNewDuration] = useState(90);
  const [newCost, setNewCost] = useState(0);
  const [newCategory, setNewCategory] = useState<StopCategory>('sightseeing');
  const [newNotes, setNewNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const [editingStopId, setEditingStopId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<Partial<ItineraryStop>>({});

  const safeDay = Math.min(Math.max(1, selectedDay), Math.max(1, dayDates.length));
  const dayStops = useMemo(
    () => trip.stops.filter((s) => s.dayNumber === safeDay),
    [trip.stops, safeDay]
  );
  const dayDuration = useMemo(() => calculateDayDurationMinutes(dayStops), [dayStops]);
  const dayCost = useMemo(
    () => dayStops.reduce((sum, s) => sum + Math.max(0, s.cost || 0), 0),
    [dayStops]
  );
  const conflictIds = useMemo(() => new Set(detectTimeConflicts(dayStops)), [dayStops]);
  const budget = useMemo(() => calculateTripBudget(trip), [trip]);

  const activeDayDate = dayDates[safeDay - 1];
  const dayWeather = useMemo(() => {
    if (!weather || !activeDayDate) return null;
    return weather.daily.find((d) => d.date === activeDayDate) ?? null;
  }, [weather, activeDayDate]);

  const routedStops = useMemo(
    () => dayStops.filter((s) => Boolean(s.location)),
    [dayStops]
  );

  const commitStops = (nextStops: ItineraryStop[]) => {
    onUpdateTrip({
      ...trip,
      stops: nextStops,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleAddCustomStop = (e: FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title) {
      setFormError('Please enter a stop title.');
      return;
    }
    setFormError(null);
    const stop: ItineraryStop = {
      id: `stop-${Date.now()}`,
      title,
      dayNumber: safeDay,
      startTime: newTime || '09:30',
      durationMinutes: Math.max(15, Number(newDuration) || 60),
      category: newCategory,
      cost: Math.max(0, Number(newCost) || 0),
      status: 'planned',
      notes: newNotes.trim(),
    };
    commitStops([...trip.stops, stop]);
    setNewTitle('');
    setNewCost(0);
    setNewNotes('');
    setAddingCustom(false);
  };

  const handleReorder = (fromIdx: number, toIdx: number) => {
    commitStops(reorderStopsWithinDay(trip.stops, safeDay, fromIdx, toIdx));
  };

  const handleSaveEdit = (stopId: string) => {
    const nextStops = trip.stops.map((s) => {
      if (s.id !== stopId) return s;
      return {
        ...s,
        title: (editDraft.title ?? s.title).trim() || s.title,
        startTime: editDraft.startTime ?? s.startTime,
        durationMinutes: Math.max(15, Number(editDraft.durationMinutes ?? s.durationMinutes)),
        cost: Math.max(0, Number(editDraft.cost ?? s.cost)),
        category: editDraft.category ?? s.category,
        notes: editDraft.notes ?? s.notes,
      };
    });
    commitStops(nextStops);
    setEditingStopId(null);
    setEditDraft({});
  };

  const slugName = trip.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'trip';

  return (
    <main className="max-w-[1160px] mx-auto px-5 md:px-8 py-8 space-y-6">
      <section className="bg-white border border-[#E5E7EB] rounded-xl p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-display text-2xl md:text-3xl font-bold tracking-tight text-[#0F172A]">
                {trip.name}
              </h1>
              {trips.length > 1 && (
                <select
                  aria-label="Switch active trip"
                  value={trip.id}
                  onChange={(e) => {
                    onSelectTrip(e.target.value);
                    setSelectedDay(1);
                  }}
                  className="h-8 px-2.5 rounded-md border border-[#E5E7EB] bg-[#F7F8FA] text-xs font-medium text-[#0F172A]"
                >
                  {trips.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#526071] tabular-nums">
              <span>{trip.destination}</span>
              <span aria-hidden="true">·</span>
              <span>
                {formatShortDate(trip.startDate)} – {formatShortDate(trip.endDate)}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {dayDates.length} day{dayDates.length === 1 ? '' : 's'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {trip.travelers} traveler{trip.travelers === 1 ? '' : 's'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onExploreDestination}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F7F8FA] text-xs font-medium text-[#0F172A] whitespace-nowrap"
            >
              <Compass className="w-3.5 h-3.5 text-[#0F766E]" />
              Find Sites
            </button>
            <button
              type="button"
              onClick={() => downloadFile(`${slugName}.ics`, buildIcsCalendar(trip), 'text/calendar')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F7F8FA] text-xs font-medium text-[#0F172A] whitespace-nowrap"
            >
              <Calendar className="w-3.5 h-3.5" />
              Export .ICS
            </button>
            <button
              type="button"
              onClick={() => downloadFile(`${slugName}.md`, buildTripMarkdown(trip), 'text/markdown')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F7F8FA] text-xs font-medium text-[#0F172A] whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Markdown
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-5 pt-4 border-t border-[#E5E7EB] tabular-nums">
          <div>
            <div className="text-xs text-[#526071]">Total stops</div>
            <div className="font-mono text-xl font-medium text-[#0F172A] mt-0.5">
              {trip.stops.length}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#526071]">Planned spend</div>
            <div className={`font-mono text-xl font-medium mt-0.5 ${budget.isOverBudget ? 'text-[#991B1B]' : 'text-[#0F172A]'}`}>
              {formatCurrency(budget.totalPlanned)}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#526071]">Remaining budget</div>
            <div className={`font-mono text-xl font-medium mt-0.5 ${budget.remaining < 0 ? 'text-[#991B1B]' : 'text-[#0F766E]'}`}>
              {formatCurrency(budget.remaining)}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#526071]">Per traveler</div>
            <div className="font-mono text-xl font-medium text-[#0F172A] mt-0.5">
              {formatCurrency(budget.perTraveler)}
            </div>
          </div>
        </div>
      </section>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          className="flex items-center gap-1.5 overflow-x-auto pb-1"
          role="tablist"
          aria-label="Trip days"
        >
          {dayDates.map((d, idx) => {
            const num = idx + 1;
            const count = trip.stops.filter((s) => s.dayNumber === num).length;
            return (
              <button
                key={d}
                type="button"
                role="tab"
                aria-selected={safeDay === num}
                onClick={() => {
                  setSelectedDay(num);
                  setRouteSummary(null);
                }}
                className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors tabular-nums ${
                  safeDay === num
                    ? 'bg-[#0F766E] text-white'
                    : 'bg-white border border-[#E5E7EB] text-[#526071] hover:text-[#0F172A]'
                }`}
              >
                Day {num} · {formatShortDate(d)}
                {count > 0 ? ` (${count})` : ''}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {routedStops.length > 0 && hasMapsKey && (
            <button
              type="button"
              onClick={() => setShowMap((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-medium whitespace-nowrap transition-colors ${
                showMap
                  ? 'border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]'
                  : 'border-[#E5E7EB] bg-white text-[#0F172A] hover:bg-[#F7F8FA]'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
              {showMap ? 'Hide Route Map' : 'Day Route Map'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setAddingCustom((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-medium whitespace-nowrap transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Stop
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#526071] px-1 tabular-nums">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-medium text-[#0F172A]">
            Day {safeDay} · {formatShortDate(activeDayDate ?? trip.startDate)}
          </span>
          <span aria-hidden="true">·</span>
          <span>{formatDurationMinutes(dayDuration)} scheduled</span>
          <span aria-hidden="true">·</span>
          <span>{formatCurrency(dayCost)} est. spend</span>
          {conflictIds.size > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-[#B45309] font-medium">
                <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                Time overlap detected
              </span>
            </>
          )}
        </div>
        {dayWeather && (
          <div className="text-[#0F766E] font-medium">
            Forecast: {formatTemperature(dayWeather.minTempC, tempUnit)} /{' '}
            {formatTemperature(dayWeather.maxTempC, tempUnit)} · {dayWeather.conditionText} (
            {Math.round(dayWeather.precipChance)}% rain)
          </div>
        )}
      </div>

      {showMap && routedStops.length > 0 && hasMapsKey && (
        <section className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[#E5E7EB] flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-medium text-[#0F172A]">Day {safeDay} route</span>
              {routeSummary && (
                <span className="text-[#526071] font-mono tabular-nums">
                  {formatDistance(routeSummary.distanceMeters / 1000)} ·{' '}
                  {formatRouteDuration(routeSummary.durationMillis)}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1 p-0.5 bg-[#F1F5F9] rounded-md">
              {(['DRIVING', 'WALKING', 'TRANSIT'] as TravelModeKey[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setTravelMode(m)}
                  className={`px-2 py-1 rounded text-[11px] font-medium ${
                    travelMode === m ? 'bg-white text-[#0F172A] shadow-sm' : 'text-[#526071]'
                  }`}
                >
                  {m === 'DRIVING' ? 'Drive' : m === 'WALKING' ? 'Walk' : 'Transit'}
                </button>
              ))}
            </div>
          </div>
          <div className="h-[340px] w-full">
            <GoogleMap
              mapId="DEMO_MAP_ID"
              defaultCenter={routedStops[0].location!}
              defaultZoom={12}
              gestureHandling="greedy"
              mapTypeControl={false}
              streetViewControl={false}
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              className="w-full h-full"
            >
              {routedStops.map((stop, idx) => (
                <AdvancedMarker key={stop.id} position={stop.location!} title={stop.title}>
                  <div className="w-7 h-7 rounded-full bg-[#0F766E] text-white text-xs font-mono font-semibold flex items-center justify-center border-2 border-white shadow">
                    {idx + 1}
                  </div>
                </AdvancedMarker>
              ))}
              {routedStops.length >= 2 && (
                <RouteLayer
                  origin={routedStops[0].location!}
                  destination={routedStops[routedStops.length - 1].location!}
                  intermediates={routedStops.slice(1, -1).map((s) => s.location!)}
                  travelMode={travelMode}
                  onSummary={setRouteSummary}
                />
              )}
            </GoogleMap>
          </div>
        </section>
      )}

      {addingCustom && (
        <form
          onSubmit={handleAddCustomStop}
          className="bg-white border border-[#0F766E]/40 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Add custom stop to Day {safeDay}
            </h2>
            <button
              type="button"
              onClick={() => setAddingCustom(false)}
              aria-label="Close custom stop form"
              className="p-1 text-[#526071] hover:text-[#0F172A]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {formError && (
            <p className="text-xs text-[#991B1B]" role="alert">
              {formError}
            </p>
          )}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-5">
              <label htmlFor="stop-title" className="block text-xs font-medium text-[#526071] mb-1">
                Stop title
              </label>
              <input
                id="stop-title"
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g. Check in at hotel or morning coffee"
                className="w-full h-10 px-3 rounded-lg border border-[#E5E7EB] text-sm text-[#0F172A]"
              />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="stop-time" className="block text-xs font-medium text-[#526071] mb-1">
                Start time
              </label>
              <input
                id="stop-time"
                type="time"
                value={newTime}
                onChange={(e) => setNewTime(e.target.value)}
                className="w-full h-10 px-2.5 rounded-lg border border-[#E5E7EB] text-sm tabular-nums"
              />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="stop-duration" className="block text-xs font-medium text-[#526071] mb-1">
                Duration (m)
              </label>
              <input
                id="stop-duration"
                type="number"
                min={15}
                step={15}
                value={newDuration}
                onChange={(e) => setNewDuration(Number(e.target.value))}
                className="w-full h-10 px-2.5 rounded-lg border border-[#E5E7EB] text-sm tabular-nums"
              />
            </div>
            <div className="md:col-span-1">
              <label htmlFor="stop-cost" className="block text-xs font-medium text-[#526071] mb-1">
                Cost ($)
              </label>
              <input
                id="stop-cost"
                type="number"
                min={0}
                value={newCost}
                onChange={(e) => setNewCost(Number(e.target.value))}
                className="w-full h-10 px-2 rounded-lg border border-[#E5E7EB] text-sm tabular-nums"
              />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="stop-cat" className="block text-xs font-medium text-[#526071] mb-1">
                Category
              </label>
              <select
                id="stop-cat"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as StopCategory)}
                className="w-full h-10 px-2 rounded-lg border border-[#E5E7EB] bg-white text-sm"
              >
                {STOP_CATEGORIES.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="flex-1">
              <label htmlFor="stop-notes" className="block text-xs font-medium text-[#526071] mb-1">
                Notes (optional)
              </label>
              <input
                id="stop-notes"
                type="text"
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder="Confirmation numbers, packing reminders, or tips"
                className="w-full h-10 px-3 rounded-lg border border-[#E5E7EB] text-sm"
              />
            </div>
            <button
              type="submit"
              className="h-10 px-5 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-medium whitespace-nowrap"
            >
              Save Stop
            </button>
          </div>
        </form>
      )}

      <section className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden" aria-label={`Day ${safeDay} itinerary`}>
        {dayStops.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <Clock className="w-8 h-8 text-[#526071] mx-auto opacity-50" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold text-[#0F172A]">
              No stops scheduled for Day {safeDay}
            </h2>
            <p className="text-sm text-[#526071] max-w-md mx-auto">
              Add live attractions straight from the Explore map, or create a custom stop for
              flights, hotels, and dining.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={onExploreDestination}
                className="px-4 py-2 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-medium"
              >
                Explore Nearby Sites
              </button>
              <button
                type="button"
                onClick={() => setAddingCustom(true)}
                className="px-4 py-2 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F7F8FA] text-sm font-medium text-[#0F172A]"
              >
                Add Custom Stop
              </button>
            </div>
          </div>
        ) : (
          <ul className="divide-y divide-[#E5E7EB]" data-testid="itinerary-stops-list">
            {dayStops.map((stop, idx) => {
              const hasConflict = conflictIds.has(stop.id);
              const isEditing = editingStopId === stop.id;
              return (
                <li
                  key={stop.id}
                  draggable={!isEditing}
                  onDragStart={() => setDragIndex(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragIndex !== null && dragIndex !== idx) {
                      handleReorder(dragIndex, idx);
                    }
                    setDragIndex(null);
                  }}
                  onDragEnd={() => setDragIndex(null)}
                  className={`p-4 md:p-5 transition-colors ${
                    dragIndex === idx ? 'opacity-50 bg-[#F0FDFA]' : 'hover:bg-[#F7F8FA]'
                  }`}
                >
                  {isEditing ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <input
                          type="text"
                          aria-label="Edit stop title"
                          value={editDraft.title ?? stop.title}
                          onChange={(e) => setEditDraft((d) => ({ ...d, title: e.target.value }))}
                          className="sm:col-span-2 h-9 px-3 rounded-md border border-[#E5E7EB] text-sm"
                        />
                        <input
                          type="time"
                          aria-label="Edit start time"
                          value={editDraft.startTime ?? stop.startTime}
                          onChange={(e) => setEditDraft((d) => ({ ...d, startTime: e.target.value }))}
                          className="h-9 px-2.5 rounded-md border border-[#E5E7EB] text-sm tabular-nums"
                        />
                        <input
                          type="number"
                          aria-label="Edit estimated cost"
                          min={0}
                          value={editDraft.cost ?? stop.cost}
                          onChange={(e) => setEditDraft((d) => ({ ...d, cost: Number(e.target.value) }))}
                          className="h-9 px-2.5 rounded-md border border-[#E5E7EB] text-sm tabular-nums"
                        />
                      </div>
                      <div className="flex items-center gap-3">
                        <input
                          type="text"
                          aria-label="Edit notes"
                          value={editDraft.notes ?? stop.notes}
                          onChange={(e) => setEditDraft((d) => ({ ...d, notes: e.target.value }))}
                          placeholder="Notes"
                          className="flex-1 h-9 px-3 rounded-md border border-[#E5E7EB] text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveEdit(stop.id)}
                          aria-label="Save changes"
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-[#0F766E] text-white text-xs font-medium"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingStopId(null);
                            setEditDraft({});
                          }}
                          className="px-3 py-1.5 rounded-md border border-[#E5E7EB] text-xs font-medium text-[#526071]"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <span
                          className="text-[#94A3B8] mt-1 cursor-grab hidden sm:inline-flex"
                          aria-hidden="true"
                          title="Drag to reorder"
                        >
                          <GripVertical className="w-4 h-4" />
                        </span>
                        <div className="w-16 shrink-0 font-mono text-sm font-medium text-[#0F172A] tabular-nums pt-0.5">
                          {stop.startTime}
                          <div className="text-[11px] font-normal text-[#526071]">
                            {formatDurationMinutes(stop.durationMinutes)}
                          </div>
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-display text-base font-semibold text-[#0F172A] leading-snug">
                              {stop.title}
                            </h3>
                            {hasConflict && (
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-[#B45309]">
                                <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                                Overlap
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#526071] tabular-nums">
                            <span className="capitalize">{stop.category}</span>
                            {stop.cost > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono text-[#0F172A]">
                                  {formatCurrency(stop.cost)}
                                </span>
                              </>
                            )}
                            {stop.address && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="truncate max-w-xs">{stop.address}</span>
                              </>
                            )}
                          </div>
                          {stop.notes && (
                            <p className="mt-1.5 text-xs text-[#334155] leading-relaxed">
                              {stop.notes}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0 pl-0 sm:pl-4">
                        <button
                          type="button"
                          onClick={() =>
                            commitStops(
                              trip.stops.map((s) =>
                                s.id === stop.id ? { ...s, status: STATUS_CYCLE[s.status] } : s
                              )
                            )
                          }
                          aria-label={`Change status of "${stop.title}" (currently ${STATUS_LABEL[stop.status]})`}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border text-xs font-medium transition-colors whitespace-nowrap ${
                            stop.status === 'completed'
                              ? 'border-[#99F6E4] bg-[#F0FDFA] text-[#0F766E]'
                              : stop.status === 'booked'
                              ? 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]'
                              : 'border-[#E5E7EB] bg-white text-[#526071]'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          {STATUS_LABEL[stop.status]}
                        </button>

                        {dayDates.length > 1 && (
                          <select
                            aria-label={`Move "${stop.title}" to another day`}
                            value={stop.dayNumber}
                            onChange={(e) =>
                              commitStops(moveStopToDay(trip.stops, stop.id, Number(e.target.value)))
                            }
                            className="h-8 px-2 rounded-md border border-[#E5E7EB] bg-white text-xs text-[#526071]"
                          >
                            {dayDates.map((_, dIdx) => (
                              <option key={dIdx + 1} value={dIdx + 1}>
                                Day {dIdx + 1}
                              </option>
                            ))}
                          </select>
                        )}

                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleReorder(idx, idx - 1)}
                          aria-label={`Move "${stop.title}" up`}
                          className="p-1.5 rounded-md border border-[#E5E7EB] text-[#526071] hover:text-[#0F172A] disabled:opacity-35"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === dayStops.length - 1}
                          onClick={() => handleReorder(idx, idx + 1)}
                          aria-label={`Move "${stop.title}" down`}
                          className="p-1.5 rounded-md border border-[#E5E7EB] text-[#526071] hover:text-[#0F172A] disabled:opacity-35"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingStopId(stop.id);
                            setEditDraft(stop);
                          }}
                          aria-label={`Edit "${stop.title}"`}
                          className="p-1.5 rounded-md border border-[#E5E7EB] text-[#526071] hover:text-[#0F172A]"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {stop.googleMapsUri && (
                          <a
                            href={stop.googleMapsUri}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Open "${stop.title}" in Google Maps`}
                            className="p-1.5 rounded-md border border-[#E5E7EB] text-[#526071] hover:text-[#0F766E]"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            commitStops(trip.stops.filter((s) => s.id !== stop.id))
                          }
                          aria-label={`Delete "${stop.title}"`}
                          className="p-1.5 rounded-md border border-[#E5E7EB] text-[#526071] hover:text-[#991B1B] hover:border-[#FECACA]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}
