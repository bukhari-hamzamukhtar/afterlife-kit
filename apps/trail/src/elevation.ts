import { haversineKm, legFrom, samplePoints, type Leg, type LngLat } from "./terrain";

/** Open-Meteo Elevation API: Copernicus DEM GLO-90, free, no key, CORS enabled. Up to 100 points per call. */
const API = "https://api.open-meteo.com/v1/elevation";

/** Ground elevations in metres, in the same order as `points`. Throws when offline or on a bad answer (7.6). */
export async function elevations(points: LngLat[], timeoutMs = 9000): Promise<number[]> {
  const out: number[] = [];
  for (let i = 0; i < points.length; i += 100) {
    const chunk = points.slice(i, i + 100);
    const lat = chunk.map((p) => p[1].toFixed(5)).join(",");
    const lng = chunk.map((p) => p[0].toFixed(5)).join(",");
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const res = await fetch(`${API}?latitude=${lat}&longitude=${lng}`, { signal: ctl.signal });
      if (!res.ok) throw new Error(`elevation lookup failed (${res.status})`);
      const body = (await res.json()) as { elevation?: unknown };
      const ele = body.elevation;
      if (!Array.isArray(ele) || ele.length !== chunk.length || ele.some((e) => typeof e !== "number" || !Number.isFinite(e))) {
        throw new Error("elevation lookup returned an unexpected answer");
      }
      out.push(...(ele as number[]));
    } finally {
      clearTimeout(timer);
    }
  }
  return out;
}

export interface Terrain {
  /** Elevation at the new checkpoint, metres. */
  ele: number;
  /** The leg from the previous checkpoint, or null for the first one. */
  leg: Leg | null;
}

/** Requirement 7.1–7.3: the elevation at `at`, and the predicted leg from the previous checkpoint if there is one. */
export async function readTerrain(at: LngLat, prev: { id: string; at: LngLat } | null): Promise<Terrain> {
  if (!prev) {
    const [ele] = await elevations([at]);
    return { ele: Math.round(ele!), leg: null };
  }
  const profile = (await elevations(samplePoints(prev.at, at))).map((e) => Math.round(e));
  const leg = legFrom(prev.id, haversineKm(prev.at, at), profile);
  return { ele: profile[profile.length - 1]!, leg: compact(leg) };
}

/** Round a leg for storage: it travels in every sync, so keep it small (7.5). */
export function compact(leg: Leg): Leg {
  return { ...leg, km: +leg.km.toFixed(3), up: Math.round(leg.up), down: Math.round(leg.down), mins: +leg.mins.toFixed(1) };
}

const nf = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });
export const metres = (m: number) => `${nf.format(m)} m`;
export const kmText = (km: number) => (km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(km < 10 ? 2 : 1)} km`);
export const minsText = (mins: number) => {
  const m = Math.max(1, Math.round(mins));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min`;
};
