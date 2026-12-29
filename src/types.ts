export type AppView = 'explore' | 'planner' | 'weather' | 'trips';

export type PlaceCategory =
  | 'all'
  | 'tourist_attraction'
  | 'park'
  | 'museum'
  | 'scenic'
  | 'restaurant';

export type SortMode = 'distance' | 'rating';

export type TravelModeKey = 'DRIVING' | 'WALKING' | 'TRANSIT' | 'BICYCLING';

export type TempUnit = 'C' | 'F';

export type StopStatus = 'planned' | 'booked' | 'completed';

export type StopCategory =
  | 'sightseeing'
  | 'nature'
  | 'museum'
  | 'food'
  | 'stay'
  | 'transport'
  | 'activity';

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export interface PlaceSummary {
  id: string;
  name: string;
  address: string;
  location: LatLngPoint;
  distanceKm: number;
  rating?: number;
  userRatingCount?: number;
  primaryTypeLabel?: string;
  photoUrl?: string;
  googleMapsUri?: string;
  openNow?: boolean | null;
  businessStatus?: string;
}

export interface PlaceReview {
  authorName: string;
  authorUri?: string;
  authorPhotoUri?: string;
  rating: number;
  relativeTime: string;
  text: string;
}

export interface PlaceDetails extends PlaceSummary {
  reviews: PlaceReview[];
  photos: string[];
  weekdayDescriptions: string[];
  websiteUri?: string;
  phoneNumber?: string;
  editorialSummary?: string;
}

export interface ItineraryStop {
  id: string;
  placeId?: string;
  title: string;
  address?: string;
  location?: LatLngPoint;
  dayNumber: number;
  startTime: string; // HH:MM (24h)
  durationMinutes: number;
  category: StopCategory;
  cost: number;
  status: StopStatus;
  notes: string;
  googleMapsUri?: string;
  rating?: number;
}

export interface TripPlan {
  id: string;
  name: string;
  destination: string;
  destinationCenter: LatLngPoint;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  travelers: number;
  budget: number;
  stops: ItineraryStop[];
  createdAt: string;
  updatedAt: string;
}

export interface WeatherCurrent {
  tempC: number;
  feelsLikeC: number;
  conditionText: string;
  conditionType: string;
  humidity: number;
  windKph: number;
  uvIndex?: number;
  precipChance: number;
  cloudCover?: number;
  isDaytime: boolean;
  iconUri?: string;
  observedAt: string;
  timeZone: string;
}

export interface WeatherDay {
  date: string; // YYYY-MM-DD
  minTempC: number;
  maxTempC: number;
  conditionText: string;
  conditionType: string;
  precipChance: number;
  precipMm: number;
  windKph: number;
  uvMax?: number;
  humidity?: number;
  sunrise?: string;
  sunset?: string;
  iconUri?: string;
}

export interface WeatherResponse {
  source: 'google-weather' | 'open-meteo';
  location: LatLngPoint;
  current: WeatherCurrent;
  daily: WeatherDay[];
  fetchedAt: string;
}

export interface RouteSummary {
  distanceMeters: number;
  durationMillis: number;
  travelMode: TravelModeKey;
}
