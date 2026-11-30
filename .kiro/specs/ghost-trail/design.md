# Design: Ghost Trail

## Overview
Ghost Trail is an app in `apps/trail`. It uses only the public API of `@afterlife/kit`: one **space** per trip,
`useCollection`/`useMutate` for data, the kit's sync, Ghost Mode banner, share link, theme toggle and transitions.
It brings its own mascot (a bat) through the kit's mascot slot. All safety logic is a pure module, so it can be
property-tested and is identical on every device.

## Data (kit collections)
| Collection | Doc id | Fields |
| --- | --- | --- |
| `settings` | `trip` | `name: string` |
| `members` | random | `name: string`, `color: string` |
| `checkpoints` | random | `name: string`, `eta: number` (ms), `lat?: number`, `lng?: number` |
| `checkins` | random | `member: string`, `checkpoint: string` ("" = none), `status: "ok" \| "help" \| "turned-back"`, `note: string`, `at: number`, `lat?: number`, `lng?: number` |

Check-ins are append-only documents, so two phones checking in offline never conflict.

## Pure logic: `apps/trail/src/logic.ts`
```ts
export type CheckinStatus = "ok" | "help" | "turned-back";
export interface Checkpoint { id: string; name: string; eta: number; lat?: number; lng?: number }
export interface Checkin { id: string; member: string; checkpoint: string; status: CheckinStatus; note: string; at: number; lat?: number; lng?: number }
export type MemberState =
  | { kind: "on-track"; next: Checkpoint | null }
  | { kind: "overdue"; next: Checkpoint; lateBy: number }
  | { kind: "help"; at: Checkin }
  | { kind: "safe-out"; at: Checkin }
  | { kind: "finished" };

export const GRACE_MS = 15 * 60_000;

/** Checkpoints sorted by eta, ties broken by id. */
export function orderCheckpoints(cps: Checkpoint[]): Checkpoint[];
/** The member's check-ins sorted by time (ties by id). */
export function checkinsOf(member: string, all: Checkin[]): Checkin[];
/** Requirement 4.1. */
export function nextCheckpoint(member: string, cps: Checkpoint[], all: Checkin[]): Checkpoint | null;
/** Requirements 4.2–4.6, evaluated at `now`. */
export function memberState(member: string, cps: Checkpoint[], all: Checkin[], now: number, grace?: number): MemberState;
/** Project lat/lng points into an SVG box (equirectangular, cos(lat) corrected, padded, aspect preserved). */
export function project(points: { lat: number; lng: number }[], width: number, height: number, pad: number):
  (p: { lat: number; lng: number }) => { x: number; y: number };
```

## Correctness properties (fast-check, `apps/trail/test/logic.property.test.ts`)
1. **Order independence:** `memberState` is the same for any permutation of the check-ins and checkpoints arrays.
   _Validates 4.8._
2. **Help wins:** if the member's latest check-in has status `help`, the state is `help`, whatever the time. _4.3._
3. **Turned back is never overdue:** if the latest check-in is `turned-back`, the state is `safe-out` for every `now`. _4.4._
4. **Monotone in time:** if a member is `overdue` at `now`, they are `overdue` (or the same non-overdue terminal state)
   at every later time with the same data, and `lateBy` grows by exactly the time added. _4.2._
5. **Checking in clears overdue:** adding an `ok` check-in at the overdue checkpoint makes the member no longer overdue
   for that checkpoint. _4.1, 4.2._
6. **Next checkpoint is after the last reached:** `nextCheckpoint` is never at or before the latest checkpoint reached,
   by ETA order. _4.1._
7. **Projection stays in the box:** every projected point lies within `[pad, width-pad] x [pad, height-pad]`. _3.2._

## UI
- **Party** (home): trip status banner ("All accounted for" / "Maya is 42 min overdue at Ridge Hut"), one card per
  member with a status ring, last check-in time, and a mini timeline. A large **Check in** button.
- **Map**: an SVG field map with procedural contour lines, campfire markers for checkpoints, each member's trail
  drawn on with an animation, and a pulsing marker at their last position. Needs no tiles and works offline.
- **Plan**: trip name, party members, checkpoints with ETAs, and the share link for the emergency contact.
- **Alarm**: when a member newly turns `overdue` or `help`, a bat swarm bursts across the screen with a red flash and
  a card naming the member and the missed checkpoint (Requirement 4.7). It fires once per member and checkpoint on each
  device.

## Identity and signed check-ins: `apps/trail/src/identity.ts`
```ts
export interface PublicProfile { id: string; name: string; color: string; publicKey: JsonWebKey }
export interface Identity extends PublicProfile { privateKey: JsonWebKey }

/** New identity: id = 22-char random id, ECDSA P-256 key pair via crypto.subtle (exported as JWK). */
export function createIdentity(name: string, color: string): Promise<Identity>;
/** Deterministic serialisation of the signed fields (member, checkpoint, status, note, at, lat, lng, photo),
 *  keys in fixed order, absent optional fields omitted. Same input → same string on every device. */
export function canonical(c: Omit<Checkin, "id" | "sig">): string;
/** Base64url ECDSA-SHA256 signature over canonical(c). */
export function sign(identity: Identity, c: Omit<Checkin, "id" | "sig">): Promise<string>;
/** True only if sig is a valid signature of canonical(c) by publicKey. Never throws. */
export function verify(publicKey: JsonWebKey, c: Omit<Checkin, "id" | "sig">, sig: string): Promise<boolean>;
/** Keep only check-ins whose `member` has a known public key and whose signature verifies. */
export function verified(checkins: Checkin[], keys: Map<string, JsonWebKey>): Promise<{ ok: Checkin[]; rejected: number }>;
/** Friend codes for QR / links: base64url(JSON(PublicProfile)) and back (null if malformed). */
export function encodeProfile(p: PublicProfile): string;
export function decodeProfile(s: string): PublicProfile | null;
```
`Checkin` gains `sig: string` and optional `photo: string`.

### Correctness properties (`apps/trail/test/identity.property.test.ts`)
11. **Round trip:** for any check-in content, `verify(pub, c, await sign(id, c))` is true.
12. **Tamper evidence:** changing any one signed field (status, member, checkpoint, at, note, lat, lng) makes `verify` false.
13. **No impersonation:** a signature made with identity A never verifies against identity B's public key.
14. **Canonical is order-independent:** `canonical` gives the same string for objects with the same fields in any key order.
15. **Friend codes round-trip:** `decodeProfile(encodeProfile(p))` equals `p`; any random string decodes to null or a valid profile, never throws.

## Terrain, grace windows and the search ring (Requirements 7–9)

### Model
Wood, Mackaness, Simpson & Armstrong (2023), *Improved prediction of hiking speeds using a data driven approach*,
PLOS ONE 18(12): e0295848, Eq. 1 and Table 2: `v = exp(a + b·φ + c·θ + d·θ²)` km/h, where θ is the walking slope
in degrees (positive uphill) and φ the hill slope in degrees. We use the coefficients for off-road terrain with
unknown obstruction, the closest match to a mountain trail: `a = 1.536, b = -0.00731, c = -0.00965, d = -0.00187`.
A leg is a straight line between two checkpoints, so it walks the slope it crosses: we take `φ = |θ|`.
On their test set the model's average error is 23.68% (Table 3; Tobler's hiking function: 26.17%). That figure
sizes the grace window. Flat-ground speed is `exp(1.536) ≈ 4.65 km/h`; it sets how fast the search ring grows.

Elevation comes from the Open-Meteo Elevation API (Copernicus DEM GLO-90, free, no key, CORS enabled), fetched while
planning, when the leader still has signal, and stored in the checkpoint document.

### Data
`checkpoints` documents gain two optional fields:

| Field | Type | Meaning |
| --- | --- | --- |
| `ele` | number | ground elevation at the checkpoint, metres |
| `leg` | `{ from: string; km: number; up: number; down: number; mins: number; profile: number[] }` | the leg that ends here: previous checkpoint id, straight-line distance, total climb and descent in metres, predicted walking minutes, sampled elevations from the previous checkpoint to this one |

### Pure module: `apps/trail/src/terrain.ts`
```ts
export type LngLat = [number, number];
export interface Leg { from: string; km: number; up: number; down: number; mins: number; profile: number[] }

/** Wood et al. (2023) off-road coefficients. */
export const WOOD: { a: number; b: number; c: number; d: number };
/** Table 3 average error, 0.2368. */
export const MODEL_ERROR: number;
/** Walking speed in km/h for a walking slope in degrees (positive uphill), with φ = |θ|. Always > 0. */
export function speedKmh(slopeDeg: number): number;
/** Flat-ground speed, speedKmh(0). */
export const FLAT_KMH: number;
/** Great-circle distance in km (haversine, R = 6371 km). Points are [lng, lat]. */
export function haversineKm(a: LngLat, b: LngLat): number;
/** Points evenly spaced on the straight line a→b, both ends included: n = clamp(ceil(km / 0.1) + 1, 2, 50). */
export function samplePoints(a: LngLat, b: LngLat): LngLat[];
/** Leg summary from a straight-line distance and elevations sampled at equal spacing along it (≥ 2 values).
 *  Each segment has length km / (n - 1), slope atan(Δh / Δd) in degrees and time length / speedKmh(slope). */
export function legFrom(from: string, km: number, profile: number[]): Leg;
/** Grace window in ms: a leg → max(10 min, MODEL_ERROR × leg.mins); no leg → GRACE_MS. */
export function graceFor(leg: Leg | null | undefined): number;
/** Search-ring radius in km after `elapsedMs` since the last signed position: clamp(h × FLAT_KMH, 0, 30). */
export function searchRadiusKm(elapsedMs: number): number;
```

### Changes to `apps/trail/src/logic.ts`
- `Checkpoint` gains `ele?: number` and `leg?: Leg`.
- `MemberState` `on-track` gains `due?: number; grace?: number`; `overdue` gains `due: number; grace: number`.
- New `dueAt(member, cps, all, grace?): { next: Checkpoint; due: number; grace: number } | null` implementing 8.1–8.2.
  The `grace` parameter (default `GRACE_MS`) applies only to checkpoints without a leg, so checkpoints without legs
  behave exactly as before.
- `memberState` marks `overdue` when `now > due + grace`, with `lateBy = now - due` (8.3).

### Correctness properties (`apps/trail/test/terrain.property.test.ts`)
17. **Speed is positive and capped:** for every slope in [-60°, 60°], `0 < speedKmh(θ) ≤ 4.66`. _7.3_
18. **Climbing costs time:** for a fixed distance, raising the end of an uphill profile never makes the leg faster.
    And while every segment is below the model's critical gradient (14°; Wood et al. report 14–16° uphill), a leg's
    minutes never decrease when its distance grows with the same profile. _7.3_
    (The first draft of this property had no slope limit, and its test failed: above the critical gradient the model
    says a longer, gentler path is faster. That is real, and it is why trails switchback.)
19. **Climb accounting:** `up ≥ 0`, `down ≥ 0` and `up - down = last - first` of the profile. _7.2_
20. **Grace window:** `graceFor(leg) ≥ 10 min` and never decreases as `leg.mins` grows; `graceFor(undefined) = GRACE_MS`. _8.1_
21. **Backwards compatible:** if no checkpoint has a leg, `memberState` equals the 4.2 rule (`now > eta + grace`) for
    every input. _8.1, 8.5_
22. **Never stricter than the plan:** whenever a member is `overdue`, `now > next.eta + grace` holds too. _8.2_
23. **A late arrival moves the deadline:** if the member's first check-in at the previous checkpoint is at `t`, they are
    not `overdue` at the next one before `t + leg.mins + grace`. _8.2_
24. **The ring only grows:** `searchRadiusKm(0) = 0`, it is non-decreasing in time, never above 30, and equal to
    `h × FLAT_KMH` below the cap. _9.2, 9.3_

### UI
- **Plan → new checkpoint:** while the sheet opens, the elevation and the leg are fetched (a cauldron "reading the
  mountain" loader). The sheet shows the elevation, a mini profile of the leg, distance, climb and descent, and
  "Nyx reads the terrain: about 1 h 12 min". The arrival field is pre-filled (badge: terrain-aware) and stays editable.
- **Lock the area:** after the tiles are saved the locked area glows on the plan map, then the app moves to the Map tab,
  which crops to it. A "Place campfires" button there leads back to checkpoint placement.
- **Map:** campfire labels carry the elevation; a trail-profile strip under the map shows the whole route's elevation
  with the campfires on it; an overdue member gets a pulsing fog ring with its radius and growth rate.
- **Party:** each card shows "due 10:42 · grace 14 min" or "40 min past due · grace was 10 min".
- **Alarm:** names the grace window that was exceeded and offers **Show search ring**.
