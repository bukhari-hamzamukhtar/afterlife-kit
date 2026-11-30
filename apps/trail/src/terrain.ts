export type LngLat = [number, number];

/** Requirement 4.2's fixed grace, used by checkpoints that have no predicted leg. */
export const GRACE_MS = 15 * 60_000;

export interface Leg {
  from: string;
  km: number;
  up: number;
  down: number;
  mins: number;
  profile: number[];
}

/** Wood et al. (2023) off-road coefficients. */
export const WOOD: { a: number; b: number; c: number; d: number } = {
  a: 1.536,
  b: -0.00731,
  c: -0.00965,
  d: -0.00187,
};

/** Table 3 average error, 0.2368. */
export const MODEL_ERROR: number = 0.2368;

/** Flat-ground speed, speedKmh(0). */
export const FLAT_KMH: number = Math.exp(WOOD.a);

/** Walking speed in km/h for a walking slope in degrees (positive uphill), with φ = |θ|. Always > 0. */
export function speedKmh(slopeDeg: number): number {
  const phi = Math.abs(slopeDeg);
  const theta = slopeDeg;
  return Math.exp(WOOD.a + WOOD.b * phi + WOOD.c * theta + WOOD.d * theta * theta);
}

/** Great-circle distance in km (haversine, R = 6371 km). Points are [lng, lat]. */
export function haversineKm(a: LngLat, b: LngLat): number {
  const R: number = 6371;
  const [lng1, lat1] = a;
  const [lng2, lat2] = b;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const lat1Rad = (lat1 * Math.PI) / 180;
  const lat2Rad = (lat2 * Math.PI) / 180;

  const sinDlat = Math.sin(dLat / 2);
  const sinDlng = Math.sin(dLng / 2);
  const cosLat1 = Math.cos(lat1Rad);
  const cosLat2 = Math.cos(lat2Rad);

  const aVal = sinDlat * sinDlat + cosLat1 * cosLat2 * sinDlng * sinDlng;
  const c = 2 * Math.atan2(Math.sqrt(aVal), Math.sqrt(1 - aVal));

  return R * c;
}

/** Points evenly spaced on the straight line a→b, both ends included: n = clamp(ceil(km / 0.1) + 1, 2, 50). */
export function samplePoints(a: LngLat, b: LngLat): LngLat[] {
  const km = haversineKm(a, b);
  const n = Math.min(Math.max(Math.ceil(km / 0.1) + 1, 2), 50);
  const points: LngLat[] = [];

  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const [lngA, latA] = a;
    const [lngB, latB] = b;
    const lng = lngA + t * (lngB - lngA);
    const lat = latA + t * (latB - latA);
    points.push([lng, lat]);
  }

  return points;
}

/** Leg summary from a straight-line distance and elevations sampled at equal spacing along it (≥ 2 values). */
export function legFrom(from: string, km: number, profile: number[]): Leg {
  const n = profile.length;
  if (n < 2) {
    return {
      from,
      km,
      up: 0,
      down: 0,
      mins: 0,
      profile,
    };
  }

  let up = 0;
  let down = 0;
  let totalMins = 0;

  const segmentKm = km / (n - 1);

  for (let i = 0; i < n - 1; i++) {
    const h1 = profile[i]!;
    const h2 = profile[i + 1]!;
    const dh = h2 - h1;

    if (dh > 0) {
      up += dh;
    } else {
      down -= dh;
    }

    // Δh is in metres and the segment in km: convert so the slope is metres over metres.
    const slopeRad = Math.atan(dh / (segmentKm * 1000));
    const slopeDeg = (slopeRad * 180) / Math.PI;
    const speed = speedKmh(slopeDeg);
    const segmentTimeHours = segmentKm / speed;
    const segmentTimeMins = segmentTimeHours * 60;
    totalMins += segmentTimeMins;
  }

  return {
    from,
    km,
    up,
    down,
    mins: totalMins,
    profile,
  };
}

/** Grace window in ms: a leg → max(10 min, MODEL_ERROR × leg.mins); no leg → GRACE_MS. */
export function graceFor(leg: Leg | null | undefined): number {
  if (!leg) {
    return GRACE_MS;
  }
  const modelErrorGrace = MODEL_ERROR * leg.mins * 60_000;
  const tenMinutes = 10 * 60_000;
  return Math.max(modelErrorGrace, tenMinutes);
}

/** Search-ring radius in km after `elapsedMs` since the last signed position: clamp(h × FLAT_KMH, 0, 30). */
export function searchRadiusKm(elapsedMs: number): number {
  const hours = elapsedMs / 3_600_000;
  const radius = hours * FLAT_KMH;
  return Math.min(Math.max(radius, 0), 30);
}