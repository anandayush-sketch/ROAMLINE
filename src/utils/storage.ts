import type { TempUnit, TripPlan } from '../types';

const TRIPS_KEY = 'roamline_trips_v1';
const ACTIVE_TRIP_KEY = 'roamline_active_trip_v1';
const TEMP_UNIT_KEY = 'roamline_temp_unit_v1';

export const DEFAULT_CENTER = { lat: 37.7749, lng: -122.4194 };

function addDays(base: Date, days: number): string {
  const next = new Date(base.getTime());
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
}

export function createStarterTrip(): TripPlan {
  const today = new Date();
  const start = addDays(today, 14);
  const end = addDays(today, 16);
  const nowIso = today.toISOString();

  return {
    id: 'starter-vacation',
    name: 'Next Vacation Plan',
    destination: 'San Francisco, CA',
    destinationCenter: { ...DEFAULT_CENTER },
    startDate: start,
    endDate: end,
    travelers: 2,
    budget: 1200,
    stops: [],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function loadTrips(): TripPlan[] {
  try {
    const raw = localStorage.getItem(TRIPS_KEY);
    if (!raw) {
      return [createStarterTrip()];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [createStarterTrip()];
    }
    return parsed as TripPlan[];
  } catch {
    return [createStarterTrip()];
  }
}

export function saveTrips(trips: TripPlan[]): void {
  try {
    localStorage.setItem(TRIPS_KEY, JSON.stringify(trips));
  } catch {
    // Ignore storage quota errors cleanly.
  }
}

export function loadActiveTripId(fallbackId: string): string {
  try {
    return localStorage.getItem(ACTIVE_TRIP_KEY) || fallbackId;
  } catch {
    return fallbackId;
  }
}

export function saveActiveTripId(id: string): void {
  try {
    localStorage.setItem(ACTIVE_TRIP_KEY, id);
  } catch {
    // Ignore storage errors.
  }
}

export function loadTempUnit(): TempUnit {
  try {
    return localStorage.getItem(TEMP_UNIT_KEY) === 'F' ? 'F' : 'C';
  } catch {
    return 'C';
  }
}

export function saveTempUnit(unit: TempUnit): void {
  try {
    localStorage.setItem(TEMP_UNIT_KEY, unit);
  } catch {
    // Ignore storage errors.
  }
}
