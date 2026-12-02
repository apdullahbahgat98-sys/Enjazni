// Geolocation helpers. Distances use Haversine; only distances are ever
// shown to other users, never coordinates.
import type { City, LatLng } from "./types";

export const NEARBY_RADIUS_M = 300;

const R = 6371000; // Earth radius in metres

export function haversineMeters(a: LatLng, b: LatLng): number {
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function isWithin300m(from: LatLng, to: LatLng): boolean {
  return haversineMeters(from, to) <= NEARBY_RADIUS_M;
}

/** Default location when the browser gives no position: Dokki, Giza. */
export const DOKKI: LatLng = { lat: 30.0311, lng: 31.2107 };

export const CITY_COORDS: Record<City, LatLng> = {
  "القاهرة": { lat: 30.0444, lng: 31.2357 },
  "الجيزة": { lat: 30.0131, lng: 31.2089 },
  "الإسكندرية": { lat: 31.2001, lng: 29.9187 },
  "المنصورة": { lat: 31.0409, lng: 31.3785 },
  "طنطا": { lat: 30.7865, lng: 31.0004 },
  "أسيوط": { lat: 27.1809, lng: 31.1837 },
  "الأقصر": { lat: 25.6872, lng: 32.6396 },
  "أسوان": { lat: 24.0889, lng: 32.8998 },
};

export function nearestCity(p: LatLng): City {
  let best: City = "القاهرة";
  let bestD = Infinity;
  for (const [city, c] of Object.entries(CITY_COORDS) as [City, LatLng][]) {
    const d = haversineMeters(p, c);
    if (d < bestD) {
      bestD = d;
      best = city;
    }
  }
  return best;
}

/** Offset a point by ~metres east/north (for placing demo data near Dokki). */
export function offsetBy(p: LatLng, eastM: number, northM: number): LatLng {
  return {
    lat: p.lat + northM / 111320,
    lng: p.lng + eastM / (111320 * Math.cos((p.lat * Math.PI) / 180)),
  };
}
