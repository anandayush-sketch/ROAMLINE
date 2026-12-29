import type {
  ItineraryStop,
  LatLngPoint,
  PlaceSummary,
  SortMode,
  StopCategory,
  TempUnit,
  TripPlan,
  WeatherDay,
} from '../types';

const EARTH_RADIUS_KM = 6371;

export function calculateHaversineKm(a: LatLngPoint, b: LatLngPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;

  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function formatDistance(km: number): string {
  if (!Number.isFinite(km) || km < 0) return '—';
  if (km < 1) {
    return `${Math.round(km * 1000)} m`;
  }
  return `${km.toFixed(km < 10 ? 1 : 0)} km`;
}

export function formatDurationMinutes(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return '0m';
  const hrs = Math.floor(minutes / 60);
  const mins = Math.round(minutes % 60);
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

export function formatRouteDuration(ms: number): string {
  return formatDurationMinutes(Math.max(1, Math.round(ms / 60000)));
}

export function formatTemperature(tempC: number, unit: TempUnit): string {
  if (!Number.isFinite(tempC)) return '—';
  const value = unit === 'F' ? (tempC * 9) / 5 + 32 : tempC;
  return `${Math.round(value)}°${unit}`;
}

export function formatWind(kph: number, unit: TempUnit): string {
  if (!Number.isFinite(kph)) return '—';
  if (unit === 'F') {
    return `${Math.round(kph * 0.621371)} mph`;
  }
  return `${Math.round(kph)} km/h`;
}

export function formatCurrency(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: safe % 1 === 0 ? 0 : 2,
  }).format(safe);
}

export function sortAndFilterPlaces(
  places: PlaceSummary[],
  query: string,
  sortBy: SortMode
): PlaceSummary[] {
  const normalized = query.trim().toLowerCase();
  const filtered = normalized
    ? places.filter(
        (p) =>
          p.name.toLowerCase().includes(normalized) ||
          p.address.toLowerCase().includes(normalized) ||
          (p.primaryTypeLabel ?? '').toLowerCase().includes(normalized)
      )
    : places;

  return [...filtered].sort((a, b) => {
    if (sortBy === 'rating') {
      const ratingDiff = (b.rating ?? 0) - (a.rating ?? 0);
      if (Math.abs(ratingDiff) > 0.001) return ratingDiff;
      return (b.userRatingCount ?? 0) - (a.userRatingCount ?? 0);
    }
    return a.distanceKm - b.distanceKm;
  });
}

export function generateDayDates(startDate: string, endDate: string): string[] {
  if (!startDate) return [];
  const start = new Date(`${startDate}T00:00:00Z`);
  const end = endDate ? new Date(`${endDate}T00:00:00Z`) : start;
  if (Number.isNaN(start.getTime())) return [];
  const safeEnd = Number.isNaN(end.getTime()) || end < start ? start : end;

  const dates: string[] = [];
  const cursor = new Date(start.getTime());
  const maxDays = 30;
  while (cursor <= safeEnd && dates.length < maxDays) {
    dates.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

export function formatShortDate(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function parseTimeToMinutes(hhmm: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) return 0;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return 0;
  return h * 60 + m;
}

export function sortStopsByTime(stops: ItineraryStop[]): ItineraryStop[] {
  return [...stops].sort(
    (a, b) => parseTimeToMinutes(a.startTime) - parseTimeToMinutes(b.startTime)
  );
}

export function calculateDayDurationMinutes(stops: ItineraryStop[]): number {
  return stops.reduce((sum, s) => sum + Math.max(0, s.durationMinutes || 0), 0);
}

export function calculateTripBudget(trip: TripPlan): {
  totalPlanned: number;
  remaining: number;
  percentUsed: number;
  isOverBudget: boolean;
  perTraveler: number;
} {
  const totalPlanned = trip.stops.reduce((sum, s) => sum + Math.max(0, s.cost || 0), 0);
  const budget = Math.max(0, trip.budget || 0);
  const remaining = budget - totalPlanned;
  const percentUsed = budget > 0 ? Math.min(100, Math.round((totalPlanned / budget) * 100)) : 0;
  const travelers = Math.max(1, trip.travelers || 1);
  return {
    totalPlanned,
    remaining,
    percentUsed,
    isOverBudget: budget > 0 && totalPlanned > budget,
    perTraveler: totalPlanned / travelers,
  };
}

export function detectTimeConflicts(stops: ItineraryStop[]): string[] {
  const sorted = sortStopsByTime(stops);
  const conflictIds = new Set<string>();
  for (let i = 0; i < sorted.length - 1; i++) {
    const current = sorted[i];
    const next = sorted[i + 1];
    const currentEnd = parseTimeToMinutes(current.startTime) + Math.max(0, current.durationMinutes);
    const nextStart = parseTimeToMinutes(next.startTime);
    if (currentEnd > nextStart) {
      conflictIds.add(current.id);
      conflictIds.add(next.id);
    }
  }
  return Array.from(conflictIds);
}

export function reorderStopsWithinDay(
  allStops: ItineraryStop[],
  dayNumber: number,
  fromIndex: number,
  toIndex: number
): ItineraryStop[] {
  const dayStops = allStops.filter((s) => s.dayNumber === dayNumber);
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= dayStops.length ||
    toIndex >= dayStops.length ||
    fromIndex === toIndex
  ) {
    return allStops;
  }

  const nextDayStops = [...dayStops];
  const [moved] = nextDayStops.splice(fromIndex, 1);
  nextDayStops.splice(toIndex, 0, moved);

  const others = allStops.filter((s) => s.dayNumber !== dayNumber);
  return [...others, ...nextDayStops];
}

export function moveStopToDay(
  allStops: ItineraryStop[],
  stopId: string,
  targetDay: number
): ItineraryStop[] {
  return allStops.map((s) => (s.id === stopId ? { ...s, dayNumber: targetDay } : s));
}

export function assessOutdoorSuitability(day: WeatherDay): {
  label: string;
  tone: 'good' | 'caution' | 'indoor';
  advice: string;
} {
  if (day.precipChance >= 65 || day.precipMm >= 10) {
    return {
      label: 'Plan indoors',
      tone: 'indoor',
      advice: 'High rain likelihood — favor museums, galleries, and covered markets.',
    };
  }
  if (day.precipChance >= 35 || day.windKph >= 35 || day.maxTempC >= 35 || day.maxTempC <= 4) {
    return {
      label: 'Mixed conditions',
      tone: 'caution',
      advice: 'Pack weather layers and keep an indoor backup stop nearby.',
    };
  }
  return {
    label: 'Ideal outdoors',
    tone: 'good',
    advice: 'Comfortable conditions for walking routes, viewpoints, and parks.',
  };
}

export function mapPrimaryTypeToStopCategory(typeLabel?: string): StopCategory {
  const t = (typeLabel ?? '').toLowerCase();
  if (t.includes('museum') || t.includes('gallery')) return 'museum';
  if (t.includes('park') || t.includes('garden') || t.includes('beach') || t.includes('trail')) {
    return 'nature';
  }
  if (
    t.includes('restaurant') ||
    t.includes('cafe') ||
    t.includes('bakery') ||
    t.includes('bar') ||
    t.includes('food')
  ) {
    return 'food';
  }
  if (t.includes('hotel') || t.includes('lodging')) return 'stay';
  return 'sightseeing';
}

function escapeIcsText(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

function formatIcsDateTime(isoDate: string, hhmm: string, addMinutes = 0): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const totalMins = parseTimeToMinutes(hhmm) + addMinutes;
  const dateObj = new Date(Date.UTC(y, (m || 1) - 1, d || 1, 0, totalMins));
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${dateObj.getUTCFullYear()}${pad(dateObj.getUTCMonth() + 1)}${pad(dateObj.getUTCDate())}` +
    `T${pad(dateObj.getUTCHours())}${pad(dateObj.getUTCMinutes())}00`
  );
}

export function buildIcsCalendar(trip: TripPlan): string {
  const dates = generateDayDates(trip.startDate, trip.endDate);
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Roamline//Travel Planner//EN',
    'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:${escapeIcsText(trip.name)}`,
  ];

  trip.stops.forEach((stop) => {
    const dayDate = dates[stop.dayNumber - 1] ?? trip.startDate;
    if (!dayDate) return;
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${stop.id}@roamline.app`);
    lines.push(`DTSTART:${formatIcsDateTime(dayDate, stop.startTime, 0)}`);
    lines.push(`DTEND:${formatIcsDateTime(dayDate, stop.startTime, stop.durationMinutes || 60)}`);
    lines.push(`SUMMARY:${escapeIcsText(stop.title)}`);
    if (stop.address) {
      lines.push(`LOCATION:${escapeIcsText(stop.address)}`);
    }
    if (stop.notes) {
      lines.push(`DESCRIPTION:${escapeIcsText(stop.notes)}`);
    }
    lines.push('END:VEVENT');
  });

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function buildTripMarkdown(trip: TripPlan): string {
  const dates = generateDayDates(trip.startDate, trip.endDate);
  const budget = calculateTripBudget(trip);
  const out: string[] = [
    `# ${trip.name}`,
    `Destination: ${trip.destination}`,
    `Dates: ${trip.startDate} to ${trip.endDate} (${dates.length} day${dates.length === 1 ? '' : 's'})`,
    `Travelers: ${trip.travelers} | Planned Spend: ${formatCurrency(budget.totalPlanned)} / ${formatCurrency(trip.budget)}`,
    '',
  ];

  dates.forEach((date, idx) => {
    const dayNum = idx + 1;
    const stops = sortStopsByTime(trip.stops.filter((s) => s.dayNumber === dayNum));
    out.push(`## Day ${dayNum} — ${formatShortDate(date)}`);
    if (stops.length === 0) {
      out.push('_No stops scheduled yet._');
    } else {
      stops.forEach((s) => {
        const meta = [
          s.startTime,
          formatDurationMinutes(s.durationMinutes),
          s.cost > 0 ? formatCurrency(s.cost) : '',
          s.status,
        ]
          .filter(Boolean)
          .join(' · ');
        out.push(`- **${s.title}** (${meta})${s.address ? ` — ${s.address}` : ''}`);
        if (s.notes) out.push(`  - Note: ${s.notes}`);
      });
    }
    out.push('');
  });

  return out.join('\n');
}
