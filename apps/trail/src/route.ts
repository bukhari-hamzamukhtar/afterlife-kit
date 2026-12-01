import type { Checkpoint } from "./logic";
import { haversineKm, type LngLat } from "./terrain";

/** One sample of the planned route: where it is, how high, and how far along the route (km). */
export interface RoutePoint {
  lng: number;
  lat: number;
  ele: number;
  d: number;
}
export interface RouteMark {
  cp: Checkpoint;
  /** Index into `points`. */
  i: number;
}

/**
 * The planned route as a 3D polyline, rebuilt from the elevation profile each campfire stores for its leg (7.5).
 * Legs are straight lines, so sample k of n sits at fraction k/(n-1) between the two campfires. A campfire without a
 * leg but with an elevation joins with a straight segment.
 */
export function buildRoute(cps: Checkpoint[]): { points: RoutePoint[]; marks: RouteMark[] } {
  const points: RoutePoint[] = [];
  const marks: RouteMark[] = [];
  let d = 0;
  cps.forEach((cp, idx) => {
    const prev = cps[idx - 1];
    const here = typeof cp.lat === "number" && typeof cp.lng === "number";
    if (!prev || typeof prev.lat !== "number" || typeof prev.lng !== "number" || !here) {
      const h = cp.ele ?? cp.leg?.profile[cp.leg.profile.length - 1];
      if (here && typeof h === "number" && points.length === 0) {
        points.push({ lng: cp.lng!, lat: cp.lat!, ele: h, d: 0 });
        marks.push({ cp, i: 0 });
      }
      return;
    }
    const leg = cp.leg;
    if (leg && leg.profile.length >= 2) {
      const n = leg.profile.length;
      if (points.length === 0) {
        points.push({ lng: prev.lng!, lat: prev.lat!, ele: leg.profile[0]!, d: 0 });
        marks.push({ cp: prev, i: 0 });
      }
      for (let k = 1; k < n; k++) {
        const f = k / (n - 1);
        points.push({ lng: prev.lng! + (cp.lng! - prev.lng!) * f, lat: prev.lat! + (cp.lat! - prev.lat!) * f, ele: leg.profile[k]!, d: d + leg.km * f });
      }
      d += leg.km;
      marks.push({ cp, i: points.length - 1 });
    } else if (typeof cp.ele === "number" && points.length > 0) {
      d += haversineKm([prev.lng!, prev.lat!], [cp.lng!, cp.lat!]);
      points.push({ lng: cp.lng!, lat: cp.lat!, ele: cp.ele, d });
      marks.push({ cp, i: points.length - 1 });
    }
  });
  return { points, marks };
}

/** The route sample nearest to a position (flat-earth distance, fine at trail scale), or null for an empty route. */
export function snapToRoute(points: RoutePoint[], at: LngLat): { i: number; km: number } | null {
  if (points.length === 0) return null;
  const k = Math.cos((at[1] * Math.PI) / 180);
  let best = 0;
  let bestD = Infinity;
  points.forEach((p, i) => {
    const dx = (p.lng - at[0]) * k * 111.32;
    const dy = (p.lat - at[1]) * 110.57;
    const dd = dx * dx + dy * dy;
    if (dd < bestD) {
      bestD = dd;
      best = i;
    }
  });
  return { i: best, km: Math.sqrt(bestD) };
}
