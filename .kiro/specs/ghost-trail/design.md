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
