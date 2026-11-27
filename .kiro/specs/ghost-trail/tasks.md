# Implementation tasks: Ghost Trail

- [ ] 1. Pure safety logic
  - [ ] 1.1 `apps/trail/src/logic.ts`: orderCheckpoints, checkinsOf, nextCheckpoint, memberState, project
    _Requirements: 3.2, 4.1–4.6, 4.8_
  - [ ] 1.2 `apps/trail/test/logic.property.test.ts`: correctness properties 1–7 with fast-check (≥200 runs each)
  - [ ] 1.3 `apps/trail/vitest.config.ts` and a `test` script in `apps/trail/package.json`

- [ ] 2. Kit additions (generic, reusable)
  - [ ] 2.1 Mascot slot: apps can replace Wisp in every kit component
  - [ ] 2.2 Jump-scare tab transitions with a configurable character
  - [ ] 2.3 Bat mascot

- [ ] 3. Screens
  - [ ] 3.1 Party screen with member states and status banner _3.1, 4.2–4.6_
  - [ ] 3.2 Check-in sheet with GPS capture and an 8 s timeout _2.1–2.4_
  - [ ] 3.3 Offline SVG field map with animated trails _3.2, 3.3_
  - [ ] 3.4 Plan screen: trip, members, checkpoints, share link _1.1–1.4_
  - [ ] 3.5 Overdue / help alarm, once per member and checkpoint _4.7_
  - [ ] 3.6 Sample trip so judges can try it instantly
