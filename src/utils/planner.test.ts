import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assessOutdoorSuitability,
  buildIcsCalendar,
  calculateDayDurationMinutes,
  calculateHaversineKm,
  calculateTripBudget,
  detectTimeConflicts,
  formatDistance,
  formatTemperature,
  generateDayDates,
  moveStopToDay,
  reorderStopsWithinDay,
  sortAndFilterPlaces,
} from './planner';
import type { ItineraryStop, PlaceSummary, TripPlan } from '../types';

const sampleStops: ItineraryStop[] = [
  {
    id: 's1',
    title: 'Pier Walk',
    dayNumber: 1,
    startTime: '09:00',
    durationMinutes: 90,
    category: 'sightseeing',
    cost: 0,
    status: 'planned',
    notes: 'Bring jacket',
  },
  {
    id: 's2',
    title: 'Art Museum',
    dayNumber: 1,
    startTime: '10:00',
    durationMinutes: 120,
    category: 'museum',
    cost: 35,
    status: 'booked',
    notes: '',
  },
  {
    id: 's3',
    title: 'Evening Dinner',
    dayNumber: 1,
    startTime: '19:00',
    durationMinutes: 90,
    category: 'food',
    cost: 85,
    status: 'planned',
    notes: '',
  },
  {
    id: 's4',
    title: 'Botanical Garden',
    dayNumber: 2,
    startTime: '09:30',
    durationMinutes: 120,
    category: 'nature',
    cost: 15,
    status: 'planned',
    notes: '',
  },
];

const sampleTrip: TripPlan = {
  id: 't1',
  name: 'Bay Weekend',
  destination: 'San Francisco',
  destinationCenter: { lat: 37.7749, lng: -122.4194 },
  startDate: '2026-05-10',
  endDate: '2026-05-12',
  travelers: 2,
  budget: 200,
  stops: sampleStops,
  createdAt: '2026-05-01T00:00:00Z',
  updatedAt: '2026-05-01T00:00:00Z',
};

test('calculateHaversineKm computes accurate nearby distances', () => {
  const sf = { lat: 37.7749, lng: -122.4194 };
  const oakland = { lat: 37.8044, lng: -122.2712 };
  const dist = calculateHaversineKm(sf, oakland);
  assert.ok(dist > 12 && dist < 15, `expected ~13.4 km, got ${dist}`);
  assert.equal(calculateHaversineKm(sf, sf), 0);
});

test('formatDistance handles meters and kilometers', () => {
  assert.equal(formatDistance(0.45), '450 m');
  assert.equal(formatDistance(2.34), '2.3 km');
  assert.equal(formatDistance(14.8), '15 km');
});

test('formatTemperature converts Celsius and Fahrenheit accurately', () => {
  assert.equal(formatTemperature(0, 'C'), '0°C');
  assert.equal(formatTemperature(0, 'F'), '32°F');
  assert.equal(formatTemperature(20, 'F'), '68°F');
});

test('sortAndFilterPlaces sorts by distance or rating and filters by query', () => {
  const places: PlaceSummary[] = [
    { id: '1', name: 'Harbor Park', address: 'A', location: { lat: 0, lng: 0 }, distanceKm: 3.1, rating: 4.9, userRatingCount: 500 },
    { id: '2', name: 'City Museum', address: 'B', location: { lat: 0, lng: 0 }, distanceKm: 0.8, rating: 4.4, userRatingCount: 1200 },
    { id: '3', name: 'Bay Overlook', address: 'C', location: { lat: 0, lng: 0 }, distanceKm: 1.5, rating: 4.7, userRatingCount: 300 },
  ];
  assert.equal(sortAndFilterPlaces(places, '', 'distance')[0].id, '2');
  assert.equal(sortAndFilterPlaces(places, '', 'rating')[0].id, '1');
  assert.equal(sortAndFilterPlaces(places, 'museum', 'distance').length, 1);
});

test('generateDayDates builds inclusive UTC date range', () => {
  assert.deepEqual(generateDayDates('2026-05-10', '2026-05-12'), [
    '2026-05-10',
    '2026-05-11',
    '2026-05-12',
  ]);
});

test('calculateTripBudget and duration summary compute correctly', () => {
  const budget = calculateTripBudget(sampleTrip);
  assert.equal(budget.totalPlanned, 135);
  assert.equal(budget.remaining, 65);
  assert.equal(budget.isOverBudget, false);
  assert.equal(budget.perTraveler, 67.5);
  assert.equal(calculateDayDurationMinutes(sampleStops.filter((s) => s.dayNumber === 1)), 300);
});

test('detectTimeConflicts flags overlapping stops on the same day', () => {
  const conflicts = detectTimeConflicts(sampleStops.filter((s) => s.dayNumber === 1));
  assert.deepEqual(conflicts.sort(), ['s1', 's2']);
});

test('reorderStopsWithinDay and moveStopToDay update order cleanly', () => {
  const reordered = reorderStopsWithinDay(sampleStops, 1, 0, 2);
  const day1 = reordered.filter((s) => s.dayNumber === 1);
  assert.equal(day1[2].id, 's1');

  const moved = moveStopToDay(sampleStops, 's1', 2);
  assert.equal(moved.find((s) => s.id === 's1')?.dayNumber, 2);
});

test('assessOutdoorSuitability reflects precipitation and temperature', () => {
  assert.equal(
    assessOutdoorSuitability({
      date: '2026-05-10',
      minTempC: 12,
      maxTempC: 20,
      conditionText: 'Clear',
      conditionType: 'CLEAR',
      precipChance: 10,
      precipMm: 0,
      windKph: 10,
    }).tone,
    'good'
  );
  assert.equal(
    assessOutdoorSuitability({
      date: '2026-05-11',
      minTempC: 10,
      maxTempC: 15,
      conditionText: 'Heavy rain',
      conditionType: 'RAIN',
      precipChance: 80,
      precipMm: 18,
      windKph: 20,
    }).tone,
    'indoor'
  );
});

test('buildIcsCalendar generates valid calendar events', () => {
  const ics = buildIcsCalendar(sampleTrip);
  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('SUMMARY:Pier Walk'));
  assert.ok(ics.includes('DTSTART:20260510T090000'));
  assert.ok(ics.includes('END:VCALENDAR'));
});
