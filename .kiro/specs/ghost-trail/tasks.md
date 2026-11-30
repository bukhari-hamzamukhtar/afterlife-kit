# Implementation tasks: Ghost Trail

- [x] 1. Pure safety logic
  - [x] 1.1 `apps/trail/src/logic.ts`: orderCheckpoints, checkinsOf, nextCheckpoint, memberState, project
    _Requirements: 3.2, 4.1–4.6, 4.8_
  - [x] 1.2 `apps/trail/test/logic.property.test.ts`: correctness properties 1–7 with fast-check (≥200 runs each)
  - [x] 1.3 `apps/trail/vitest.config.ts` and a `test` script in `apps/trail/package.json`

- [x] 2. Kit additions (generic, reusable)
  - [x] 2.1 Mascot slot: apps can replace Wisp in every kit component
  - [x] 2.2 Jump-scare tab transitions with a configurable character
  - [x] 2.3 Bat mascot

- [x] 3. Screens
  - [x] 3.1 Party screen with member states and status banner _3.1, 4.2–4.6_
  - [x] 3.2 Check-in sheet with GPS capture and an 8 s timeout _2.1–2.4_
  - [x] 3.3 Offline SVG field map with animated trails _3.2, 3.3_
  - [x] 3.4 Plan screen: trip, members, checkpoints, share link _1.1–1.4_
  - [x] 3.5 Overdue / help alarm, once per member and checkpoint _4.7_
  - [x] 3.6 Sample trip so judges can try it instantly

- [x] 4. Review fix found by property tests
  - [x] 4.1 Properties 8–10 (`test/overdue.property.test.ts`) failed on the first implementation: it measured
        "overdue" from the last check-in instead of the next checkpoint's ETA, and a ping that was not at a checkpoint
        reset progress to the first checkpoint. Counterexample: checkpoints at 11:00 and 12:00, check-in at 11:00 on
        time, `now` = 11:12 → reported overdue. Rewrote `nextCheckpoint` / `memberState` to the rule in
        requirements 4.1–4.2. All 10 properties pass. _Requirements: 4.1, 4.2_

- [x] 5. Identity and signed check-ins
  - [x] 5.1 `apps/trail/src/identity.ts` per design.md (crypto.subtle ECDSA P-256, JWK export) _Requirements: 5.1–5.4_
  - [x] 5.2 `apps/trail/test/identity.property.test.ts`: properties 11–15 with fast-check (≥50 runs; crypto is slow)

- [x] 6. Review fix (security)
  - [x] 6.1 Ids were random, and the member list (id → public key) is synced and editable by anyone with the trip
        link, so an attacker could replace a member's key and sign check-ins as them. Ids are now self-certifying
        (`idForKey` = SHA-256 of the public key) and `verified` rejects keys that don't match their id. Property 16
        (`identity.property.test.ts`) proves a swapped key can't impersonate. _Requirements: 5.2, 5.4_

- [x] 7. Terrain model, grace windows and search ring (pure)
  - [x] 7.1 `apps/trail/src/terrain.ts` per design.md: WOOD, MODEL_ERROR, speedKmh, FLAT_KMH, haversineKm,
        samplePoints, legFrom, graceFor, searchRadiusKm _Requirements: 7.2, 7.3, 8.1, 9.2_
  - [x] 7.2 `logic.ts`: `ele`/`leg` on Checkpoint, `dueAt`, and `memberState` with due times and grace windows;
        checkpoints without a leg keep the old rule _Requirements: 8.1–8.5_
  - [x] 7.3 `apps/trail/test/terrain.property.test.ts`: properties 17–24 with fast-check (≥200 runs each)
  - [x] 7.4 Review fixes. The first implementation's own properties could not see its biggest bug, because they
        only compared legs with each other. The requirement-derived properties (task 8) failed at once:
        `legFrom` took the slope as `atan(Δh in metres / segment in km)`, so every rise looked like a wall.
        Counterexample: a 50 m segment rising 1 m was predicted at 4,152,835 minutes (about 7.9 years) instead of
        0.6. Also fixed: the first checkpoint ignored its own grace window (8.1), and `logic.ts` and `terrain.ts`
        imported values from each other. The first draft of property 18 was too strong and is restated in design.md
        (above the 14° critical gradient a longer, gentler path is faster). _Requirements: 7.3, 8.1_

- [x] 8. Independent properties (the spec-skeptic method)
  - [x] 8.1 `apps/trail/test/skeptic.property.test.ts`: properties written from requirements 7–9 alone, each checked
        against an oracle built from the requirement text, never from `src/`. The `spec-skeptic` agent
        (`.kiro/agents/spec-skeptic.md`) packages the method with no read access to `src/`, and the
        `spec-skeptic-on-requirements` hook calls it whenever a requirements file changes. Every failure is either a
        bug to fix in 7.x or a wrong reading of the spec to clarify in requirements.md.

- [ ] 9. Screens
  - [ ] 9.1 Elevation lookup (`elevation.ts`, Open-Meteo, cached in the checkpoint doc) _7.1, 7.2, 7.5, 7.6_
  - [ ] 9.2 Plan: terrain-aware checkpoint sheet; lock → glow → Map tab _7.1–7.4_
  - [ ] 9.3 Map: elevation on campfires, trail-profile strip, search ring _7.1, 9.1–9.4_
  - [ ] 9.4 Party and alarm: due time, grace window, Show search ring _8.4, 9.5_
  - [ ] 9.5 Sample trip on real terrain (Paradise, Mount Rainier), legs from real elevations
