# Implementation tasks: practice data and a guided tour

- [x] 1. Kit: spaces
  - [x] 1.1 `packages/afterlife/src/sync/space.ts`: `removeSpaceEntry`, `decideOnOpen`, `openedFromLink` (set in
        `resolveSpace`), `getCurrentSpace` _Requirements: 1.3, 1.4, 3.2–3.4_
  - [x] 1.2 `packages/afterlife/src/react/provider.tsx`: `SpacesApi.remove`; `create`, `rename` and `remove` read
        the latest list from storage _Requirements: 1.2, 1.3, 1.5_
  - [x] 1.3 `packages/afterlife/test/spaces.property.test.ts`: properties 1–5 with fast-check (≥300 runs each)

- [x] 2. Kit: the space button, practice spaces and the tour
  - [x] 2.1 `react/spaces.tsx`: yellow "+", actions, badges, delete with in-sheet confirmation _Requirement 2, 1.1_
  - [x] 2.2 `react/practice.tsx`: `usePractice` _Requirement 3_
  - [x] 2.3 `react/tour.tsx`: `Tour` _Requirement 4_
  - [x] 2.4 Styles in `theme/base.css`; exports in `src/index.ts`

- [x] 3. Ghost Trail
  - [x] 3.1 `loadSample(put, me, now)` and `apps/trail/test/practice.property.test.ts` (property 6) _Requirement 5.1_
  - [x] 3.2 Shell: `usePractice`, switcher actions and badges, `Brewing` while loading _Requirement 3_
  - [x] 3.3 `TRAIL_TOUR`, the `Tour`, and alarms held back while touring _Requirement 4_
  - [x] 3.4 Party empty state: "Import practice trip"

- [x] 4. Ledger After Dark
  - [x] 4.1 `loadSample(put, name, now)` and `apps/ledger/test/practice.property.test.ts` (property 7) _Requirement 5.2_
  - [x] 4.2 `usePractice`, switcher actions and badges, the tour (6 cards) and its strings in all 10 languages
  - [x] 4.3 Home empty state: import a practice shop
