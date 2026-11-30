import { GRACE_MS, graceFor, type Leg } from "./terrain";

export { GRACE_MS };

export type CheckinStatus = "ok" | "help" | "turned-back";

export interface Checkpoint {
  id: string;
  name: string;
  eta: number;
  lat?: number;
  lng?: number;
  ele?: number;
  leg?: Leg;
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
  | { kind: "on-track"; next: Checkpoint | null; due?: number; grace?: number }
  | { kind: "overdue"; next: Checkpoint; lateBy: number; due: number; grace: number }
  | { kind: "help"; at: Checkin }
  | { kind: "safe-out"; at: Checkin }
  | { kind: "finished" };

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

/**
 * Due time calculation: Requirement 8.1–8.2.
 * Returns the next checkpoint, due time, and grace window.
 * If no leg exists, uses the fixed grace (GRACE_MS).
 * Due time is the later of:
 *   (a) the checkpoint's planned ETA
 *   (b) the member's first check-in at the previous checkpoint + the leg's predicted walking time
 */
export function dueAt(
  member: string,
  cps: Checkpoint[],
  all: Checkin[],
  grace?: number,
): { next: Checkpoint; due: number; grace: number } | null {
  const ordered = orderCheckpoints(cps);
  const reached = reachedIndex(member, ordered, all);

  const next = ordered[reached + 1];
  if (!next) return null;
  // 8.1: a checkpoint with a leg gets its own grace window; one without keeps the fixed grace.
  const effectiveGrace = next.leg ? graceFor(next.leg) : (grace ?? GRACE_MS);

  // Nothing reached yet, or no leg: the planned arrival is the deadline (4.2).
  const prev = reached >= 0 ? ordered[reached] : undefined;
  if (!prev || !next.leg) return { next, due: next.eta, grace: effectiveGrace };

  // 8.2: the first verified check-in at the checkpoint they last reached, plus the predicted walk.
  const firstAtPrev = checkinsOf(member, all).find((ci) => ci.checkpoint === prev.id);
  const rebased = firstAtPrev ? firstAtPrev.at + next.leg.mins * 60_000 : -Infinity;
  return { next, due: Math.max(next.eta, rebased), grace: effectiveGrace };
}

/**
 * Requirements 4.2–4.6 and 8.3, evaluated at `now`.
 * - overdue when `now > due + grace`, with `lateBy = now - due`
 * - checkpoints without a leg use the fixed 15-minute grace and eta-based due
 * - checkpoints with a leg use the terrain-aware due time and grace window
 */
export function memberState(
  member: string,
  cps: Checkpoint[],
  all: Checkin[],
  now: number,
  grace?: number,
): MemberState {
  const ordered = orderCheckpoints(cps);
  const mine = checkinsOf(member, all);
  const last = mine[mine.length - 1];

  if (last?.status === "help") return { kind: "help", at: last };
  if (last?.status === "turned-back") return { kind: "safe-out", at: last };

  const reached = reachedIndex(member, ordered, all);
  if (ordered.length > 0 && reached === ordered.length - 1) return { kind: "finished" };

  const next = ordered[reached + 1] ?? null;
  if (!next) return { kind: "on-track", next: null };

  // Calculate due time and grace using dueAt
  const dueInfo = dueAt(member, cps, all, grace);
  if (!dueInfo) return { kind: "on-track", next: null };

  const { due, grace: effectiveGrace } = dueInfo;

  if (now > due + effectiveGrace) {
    return {
      kind: "overdue",
      next,
      lateBy: now - due,
      due,
      grace: effectiveGrace,
    };
  }

  return {
    kind: "on-track",
    next,
    due,
    grace: effectiveGrace,
  };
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