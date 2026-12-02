# Design: practice data and a guided tour

## Overview

Everything generic lives in the kit (`packages/afterlife`): space removal, the space button and sheet, practice
spaces and the tour. An app supplies:

- its practice loader;
- its tour cards;
- two booleans saying whether the current space holds data.

The decisions are pure functions in `sync/space.ts`, so they can be property-tested without a browser.

## API contract

### `packages/afterlife/src/sync/space.ts` (pure, plus storage helpers)

```ts
/** Removes `id` from a device's list (Requirement 1.3, 1.4). Ids that are not in the list leave it unchanged. */
export function removeSpaceEntry(
  spaces: SpaceEntry[],
  current: string,
  id: string,
  fresh: () => SpaceEntry,
): { spaces: SpaceEntry[]; current: string };
//   Rules:
//   - id not in spaces: return { spaces, current } unchanged.
//   - Otherwise rest = spaces without id.
//   - id !== current: return { spaces: rest, current }.
//   - rest is empty: f = fresh(); return { spaces: [f], current: f.id }.
//   - Otherwise: current becomes rest[min(index of id, rest.length - 1)].id.

export type OpenDecision = { action: "keep" } | { action: "fresh"; remove: string[] };

/** What a page load does about practice data (Requirement 3.2–3.4). */
export function decideOnOpen(o: {
  current: string;
  spaces: string[];
  practice: string[];
  hasData: boolean;
  fromLink: boolean;
}): OpenDecision;
//   Rules:
//   - fromLink: keep.
//   - current is not practice and hasData: keep.
//   - Otherwise fresh. Remove every listed space that is a practice space, plus current when !hasData.
//     Keep remove in list order.

/** True when this page load opened a space from a `?space=` share link. resolveSpace sets it. */
export function openedFromLink(): boolean;

/** The current space id saved on this device, or null. */
export function getCurrentSpace(app: string): string | null;
```

### `packages/afterlife/src/react/provider.tsx`

- `SpacesApi.remove(id: string): void` (new).
  - Read the latest list and current from storage (`listSpaces(app)`, `getCurrentSpace(app)`), then apply
    `removeSpaceEntry`.
  - Save the list.
  - If the current space changed, switch to the new one.
  - Delete the database `afterlife-${app}-${id}` with `indexedDB.deleteDatabase`, wrapped in try/catch. The request
    completes once the old store closes.
- `create` and `rename` SHALL also read the latest list with `listSpaces(app)`, never the list captured at render
  time (Requirement 1.5).

### `packages/afterlife/src/react/spaces.tsx`

```ts
export interface SpaceAction { label: string; icon?: ReactNode; onClick: () => void }
export interface SpaceSwitcherProps {
  noun: string;
  label?: string;
  actions?: SpaceAction[];           // shown first in the sheet, as full-width buttons
  badges?: Record<string, string>;   // spaceId -> short badge text, e.g. "practice"
}
```

The header renders:

```tsx
<div className="al-space">
  <button className="al-space-name">{name}</button>
  <button className="al-space-plus" data-tour="spaces" aria-label="Your {noun}s: switch, add, delete or practice">+</button>
</div>
```

Either button opens the sheet.

Each row in the sheet offers:

- open;
- rename (✎);
- delete (🗑, `aria-label="Delete {name}"`).

Delete swaps the row for an inline confirmation: "Delete {name} from this phone?" with `Delete`
(`al-btn al-btn--danger`) and `Cancel` buttons. Confirming calls `remove(id)` and shows the toast "Deleted {name}".

An action closes the sheet before it runs.

### `packages/afterlife/src/react/practice.tsx`

```ts
type Put = ReturnType<typeof useMutate>["put"];
export interface PracticeOptions {
  load: (put: Put) => Promise<void>;          // writes practice data into the current, empty space
  name: string;                               // name of a new practice space
  hasData: boolean;                           // the current space holds records
  onFresh?: (how: "open" | "import") => void; // after practice data finishes loading
}
export function usePractice(o: PracticeOptions): {
  importPractice: () => void;
  badges: Record<string, string>;   // every practice space id -> "practice"
  isPractice: (id: string) => boolean;
  loading: boolean;
};
```

**Storage:**

- `afterlife:${app}:practice` holds a JSON array of practice space ids.
- `afterlife:${app}:practice-pending` holds JSON `{ id, how }`.

Read both with try/catch, because storage may be blocked.

**Effect 1, pending load.** It runs when all of these are true:

- the stored pending id equals the current space;
- `!hasData`;
- no load is in flight for this space.

It then does the following, in order:

1. sets `loading`;
2. awaits `load(put)`;
3. adds the space to the practice list;
4. clears the pending entry;
5. clears `loading`;
6. calls `onFresh(how)`.

**Effect 2, once per page load.** It is guarded by a module-level `Set` of app ids already decided. If a pending
entry exists, it does nothing. Otherwise it calls `decideOnOpen` with these inputs:

- the current space;
- every space id;
- the practice list;
- `hasData`;
- `openedFromLink()`.

On `fresh`, it calls `const id = create(name)`, writes the pending entry `{ id, how: "open" }`, then calls `remove`
for each id in `remove`.

**`importPractice()`:** `const id = create(name)`, then write the pending entry `{ id, how: "import" }`.

**Housekeeping:** `remove` also drops the id from the practice list. Wrap it inside the hook, so that a deleted
practice id never stays in storage.

### `packages/afterlife/src/react/tour.tsx`

```ts
export interface TourStep {
  id: string;
  title: string;
  body: ReactNode;
  target?: string;      // CSS selector of the control this card explains
  before?: () => void;  // runs once when the step opens, e.g. navigate to a tab
}
export interface TourProps {
  steps: TourStep[];
  open: boolean;
  onClose: (how: "done" | "skipped") => void;
  labels?: { next?: string; back?: string; skip?: string; done?: string };
}
export function Tour(p: TourProps): ReactNode;  // rendered into document.body with a portal
```

**DOM:**

```html
<div class="al-tour" role="dialog" aria-modal="true" aria-labelledby="al-tour-title">
  <div class="al-tour-shade" />                       <!-- only when the card has no target on screen -->
  <div class="al-tour-hole" style="top/left/width/height" />  <!-- target rect, padded by 8 px -->
  <div class="al-tour-card" style="top/left">
    <div class="al-tour-step">3 / 8</div>
    <h3 id="al-tour-title">…</h3>
    <div class="al-tour-body">…</div>
    <div class="al-tour-actions">
      <button class="al-tour-skip">Skip all</button>
      <span class="al-grow" />
      <button class="al-btn">Back</button>               <!-- from the second card -->
      <button class="al-btn al-btn--primary">Next|Done</button>
    </div>
    <div class="al-tour-dots"><i class="on" />…</div>
  </div>
</div>
```

**Behaviour:**

1. **Entering a step.**
   1. Run `before` once.
   2. Then look for `target` every 100 ms, for up to 1500 ms, until there is an element whose rect has non-zero size.
   3. When it is found, call `scrollIntoView({ block: "center" })`, with `behavior: "smooth"` unless the user
      prefers reduced motion.
   4. If it is never found, centre the card and show the shade.
2. **Tracking the target.** While the tour is open, a `requestAnimationFrame` loop re-reads the target's rect and
   updates state when it moves by more than 1 px.
3. **Placing the card.** The width is `W = min(340, innerWidth - 32)`, and `H` is the card's measured height.
   - Horizontally: `left = clamp(rect.centerX - W/2, 16, innerWidth - W - 16)`.
   - Below the hole when it fits: `top = rect.bottom + 8 + 12`.
   - Otherwise above it: `top = max(16, rect.top - 8 - 12 - H)`.
   - Centred when there is no target: `top = (innerHeight - H) / 2`.
4. **Keyboard.**
   - Escape calls `onClose("skipped")`.
   - Right arrow or Enter goes to the next card, or calls `onClose("done")` on the last card.
   - Left arrow goes back.
5. **Focus.** Every step change focuses the primary button.
6. **Opening.** Each time `open` becomes true, the tour starts at the first card.
7. **Clicks on the shade** do nothing.

### Styles: `packages/afterlife/src/theme/base.css`

**Space button:**

- **`.al-space`:** a flex row with an 8 px gap.
- **`.al-space-name`:** looks like the old `.al-space-btn`.
- **`.al-space-plus`:**
  - a 24 px circle, background `#ffd23f`, glyph colour `#1d1400`, 800 weight;
  - three soft pulses on load;
  - scales up a little on hover;
  - a yellow outline on `:focus-visible`.
- **`.al-badge`:** a small, uppercase yellow-tinted pill.
- **`.al-btn--danger`:** background `var(--danger)`, white text.

**Tour:**

- **`.al-tour`:** fixed, `inset: 0`, `z-index: 9000`.
- **`.al-tour-shade`:** fills the screen with `rgba(3,6,12,.62)`.
- **`.al-tour-hole`:**
  - shadow `0 0 0 9999px rgba(3,6,12,.62)`;
  - a 2 px yellow ring with a soft yellow glow;
  - 14 px radius;
  - animated moves.
- **`.al-tour-card`:**
  - background `var(--bg-2)`, border `var(--line)`, 16 px radius;
  - the kit's shadow;
  - animated `top` and `left`.
- **`.al-tour-step`:** yellow, uppercase.
- **`.al-tour-dots i.on`:** yellow.
- **Reduced motion:** `@media (prefers-reduced-motion: reduce)` turns off the transitions and the pulse.

### Exports: `packages/afterlife/src/index.ts`

- `Tour`, `TourStep`, `TourProps`
- `usePractice`, `PracticeOptions`
- `SpaceAction`
- `removeSpaceEntry`, `decideOnOpen`, `openedFromLink`, `getCurrentSpace`, `OpenDecision`

## Correctness properties

1. **Never empty:** for any list, current space and id, `removeSpaceEntry` returns a non-empty list that contains
   its `current`. _1.3, 1.4_
2. **Only the target goes:** the result holds exactly the input's spaces minus `id`, in the same order, plus the
   fresh space only when nothing else is left. Removing a space that is not current leaves `current` unchanged.
   _1.2, 1.3_
3. **Unknown id:** removing an id that is not in the list returns the input unchanged. _1.2_
4. **Real data is safe:** for any input to `decideOnOpen`, `remove` never contains a non-practice space other than an
   empty current one. Every id in `remove` is in `spaces`. _3.4_
5. **Links and real data are kept:** if `fromLink`, or the current space is not practice and holds data, the
   decision is `keep`. Otherwise it is `fresh`. _3.2, 3.3_
6. **Ghost Trail practice is fresh:** for any load time `t`, after `loadSample(put, me, t)`, `memberState` at `t`
   reports exactly one member overdue (Maya) and none needing help. Every checkpoint ETA is within `[t - 4 h, t + 6 h]`.
   _5.1_
7. **Ledger practice is fresh:** for any load time `t`, every entry `at` and customer `createdAt` written by
   `loadSample(put, name, t)` is ≤ `t` and ≥ `t - 30 days`. _5.2_

## The apps

### Ghost Trail (`apps/trail/src/App.tsx`, `sample.ts`)

**Sample:** `loadSample(put, me, now = Date.now())`. Use `now` for every time.

**`Shell`:**

- `const [touring, setTouring] = useState(false)`.
- Practice:

  ```ts
  usePractice({
    name: "Blackwood Ridge Loop",
    hasData: members.length > 0 || checkpoints.length > 0,
    load: (put) => loadSample(put, me),
    onFresh: (how) => (how === "open" ? setTouring(true) : toast("A fresh practice trip is ready", "happy")),
  })
  ```

- The header switcher gets `badges` and two actions:
  - `{ label: "Import practice trip", icon: "✨" }`
  - `{ label: "Take the tour", icon: "🦇" }`
- Render `<Brewing open={loading} label="Summoning a practice party…" />`.
- Render `<Tour open={touring} steps={TRAIL_TOUR} onClose={() => { setTouring(false); navigate("/"); }} />`.
- Render `Alarms` only when `!touring` (4.6).

**Party empty state:** replace "Try a sample trip" with "Import practice trip", which calls `importPractice`, and
keep "Plan a trip".

**`TRAIL_TOUR`** (8 cards):

| # | Target | `before` | Title | Body |
| --- | --- | --- | --- | --- |
| 1 | none | `navigate("/")` | This is a practice trip | Real terrain on Mount Rainier, made-up hikers. Take the one-minute tour, or skip it and explore. |
| 2 | `.status-card` | | Maya missed her campfire | Each leg gets a grace window that fits its climb. Miss it, and every phone that has synced sounds the alarm, even the one at home. |
| 3 | `.map-card` | `navigate("/map")` | Her search ring | How far Maya could have walked since her last signed check-in. It grows about 77 m a minute. |
| 4 | `.maplibregl-ctrl-compass` | | Tilt the mountain | Drag the compass to tilt and turn the map. |
| 5 | `.pf-toggle` | | The trail profile | Flip it to 3D and drag it. Every hiker stands where they were last seen. |
| 6 | `.plan-map` | `navigate("/plan")` | Plan your own trip | Draw the area and lock it, so the map works offline. Then drop campfires: each one reads the real elevation and sets a fair arrival time. |
| 7 | `.al-fab` | | Check in, even with zero bars | Your phone signs every check-in with its own key, so nobody can fake yours. It syncs as soon as any phone finds a signal. |
| 8 | `[data-tour=spaces]` | `navigate("/")` | Your trips live here | Start a new trip, delete one, or import a fresh practice trip whenever you like. |

### Ledger After Dark (`apps/ledger/src/App.tsx`, `sample.ts`, `strings.ts`)

**Sample:** `loadSample(put, shopName = "Moonlight Corner Store", now = Date.now())`. Use `now` for every time.

**`App`:**

- `usePractice({ name: "Moonlight Corner Store", hasData: customers.length > 0, load: (put) => loadSample(put), onFresh })`, where `onFresh` opens the tour when `how` is `"open"`, and otherwise shows a toast.
- The switcher gets `badges` and two actions: `t("importPractice")` and `t("takeTour")`.
- Render `<Brewing>` while loading.
- Render `<Tour labels={…t()…}>`.

**Home empty state:** the sample button calls `importPractice`.

**Tour** (6 cards). Each title and body is a string key in `strings.ts`, with `en` plus all nine other languages:

| # | Target | Title | Body |
| --- | --- | --- | --- |
| 1 | none | This is a practice shop | Moonlight Corner Store, with made-up customers. Take the tour, or skip it and explore. |
| 2 | `.hero-total` | What you're owed | Live totals from every phone in the shop, even with no signal. |
| 3 | `.search` | Find anyone | Search by name or phone. Tap a customer to give credit, take a payment or snap a receipt. |
| 4 | `.al-fab` | Add a customer | It saves instantly, signal or not. |
| 5 | `button[aria-label^="Language"]` | Their language | Reminders go out in the customer's language: 10 of them, with Arabic and Urdu right to left. |
| 6 | `[data-tour=spaces]` | Your shops live here | Start a new shop, delete one, or import a fresh practice shop whenever you like. |

**Other new keys:** `importPractice`, `takeTour`, `tourNext`, `tourBack`, `tourSkip`, `tourDone`, `practiceReady`.
