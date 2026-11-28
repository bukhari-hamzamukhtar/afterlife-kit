export type CheckinStatus = "ok" | "help" | "turned-back";

export interface Checkpoint {
  id: string;
  name: string;
  eta: number;
  lat?: number;
  lng?: number;
}

export interface Checkin {
  id: string;
  member: string;
  checkpoint: string;
  status: CheckinStatus;
  note: string;
  at: number;
  lat?: number;
  lng?: number;
  /** Optional photo id (collection "photos"). */
  photo?: string;
  /** Base64url ECDSA signature by the member's device key (see identity.ts). */
  sig?: string;
}

export type MemberState =
  | { kind: "on-track"; next: Checkpoint | null }
  | { kind: "overdue"; next: Checkpoint; lateBy: number }
  | { kind: "help"; at: Checkin }
  | { kind: "safe-out"; at: Checkin }
  | { kind: "finished" };

export const GRACE_MS = 15 * 60_000;

/** Checkpoints sorted by eta, ties broken by id. */
export function orderCheckpoints(cps: Checkpoint[]): Checkpoint[] {
  return [...cps].sort((a, b) => {
    if (a.eta !== b.eta) {
      return a.eta - b.eta;
    }
    return a.id.localeCompare(b.id);
  });
}

/** The member's check-ins sorted by time (ties by id). */
export function checkinsOf(member: string, all: Checkin[]): Checkin[] {
  return all
    .filter((ci) => ci.member === member)
    .sort((a, b) => {
      if (a.at !== b.at) {
        return a.at - b.at;
      }
      return a.id.localeCompare(b.id);
    });
}

/** Index (in ETA order) of the furthest checkpoint the member has checked in at, or -1. */
function reachedIndex(member: string, ordered: Checkpoint[], all: Checkin[]): number {
  let best = -1;
  for (const ci of all) {
    if (ci.member !== member || ci.checkpoint === "") continue;
    const i = ordered.findIndex((cp) => cp.id === ci.checkpoint);
    if (i > best) best = i;
  }
  return best;
}

/**
 * Requirement 4.1: the earliest checkpoint after the furthest one the member has reached.
 * Pings that are not at a checkpoint never move progress backwards.
 */
export function nextCheckpoint(member: string, cps: Checkpoint[], all: Checkin[]): Checkpoint | null {
  const ordered = orderCheckpoints(cps);
  return ordered[reachedIndex(member, ordered, all) + 1] ?? null;
}

/** Requirements 4.2–4.6, evaluated at `now`. `lateBy` is measured from the missed checkpoint's ETA. */
export function memberState(
  member: string,
  cps: Checkpoint[],
  all: Checkin[],
  now: number,
  grace: number = GRACE_MS,
): MemberState {
  const ordered = orderCheckpoints(cps);
  const mine = checkinsOf(member, all);
  const last = mine[mine.length - 1];
  if (last?.status === "help") return { kind: "help", at: last };
  if (last?.status === "turned-back") return { kind: "safe-out", at: last };
  const reached = reachedIndex(member, ordered, all);
  if (ordered.length > 0 && reached === ordered.length - 1) return { kind: "finished" };
  const next = ordered[reached + 1] ?? null;
  if (next && now > next.eta + grace) return { kind: "overdue", next, lateBy: now - next.eta };
  return { kind: "on-track", next };
}

/** Project lat/lng points into an SVG box (equirectangular, cos(lat) corrected, padded, aspect preserved). */
export function project(
  points: { lat: number; lng: number }[],
  width: number,
  height: number,
  pad: number
): (p: { lat: number; lng: number }) => { x: number; y: number } {
  if (points.length === 0) {
    return () => ({ x: pad, y: pad });
  }
  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  let minLat = Math.min(...lats);
  let maxLat = Math.max(...lats);
  let minLng = Math.min(...lngs);
  let maxLng = Math.max(...lngs);
  const epsilon = 1e-6;
  if (minLat === maxLat) {
    minLat -= epsilon;
    maxLat += epsilon;
  }
  if (minLng === maxLng) {
    minLng -= epsilon;
    maxLng += epsilon;
  }
  const midLat = (minLat + maxLat) / 2;
  const cosLat = Math.cos((midLat * Math.PI) / 180);
  const lngRange = maxLng - minLng;
  const latRange = maxLat - minLat;
  const adjustedLngRange = lngRange * cosLat;
  const aspectRatio = adjustedLngRange / latRange;
  const boxAspect = (width - 2 * pad) / (height - 2 * pad);
  let scale: number;
  let xOffset: number;
  let yOffset: number;
  if (aspectRatio > boxAspect) {
    scale = (width - 2 * pad) / adjustedLngRange;
    const rawHeight = latRange * scale;
    yOffset = (height - rawHeight) / 2;
    xOffset = pad;
  } else {
    const rawWidth = adjustedLngRange * (height - 2 * pad) / latRange;
    scale = (height - 2 * pad) / latRange;
    xOffset = (width - rawWidth) / 2;
    yOffset = pad;
  }
  return (p: { lat: number; lng: number }) => {
    const x = xOffset + (p.lng - minLng) * scale * cosLat;
    const y = yOffset + (maxLat - p.lat) * scale;
    return { x, y };
  };
}