---
inclusion: always
---

# Tech stack and rules

## Stack
- TypeScript (strict), ES modules, npm workspaces.
- React 18 + Vite for the apps. `motion` (Framer Motion) for animation. Plain CSS with custom properties for theming.
- IndexedDB via the `idb` package for persistence.
- `vite-plugin-pwa` for the service worker and installability.
- Vitest for tests, **fast-check for property-based tests** of all merge/clock/sync logic.
- Sync relay: a Vercel serverless function (`api/sync.ts` in each app) backed by Vercel Blob.

## Data model (do not deviate)
- All state is derived from an append-only log of **operations**. An operation sets one field of one document:
  `{ id, hlc, device, collection, doc, field, value }`. Deleting a document sets the reserved field `_deleted` to `true`.
- Ordering uses a **Hybrid Logical Clock** encoded as a fixed-width string so that string comparison equals clock order.
- Conflict rule: per (collection, doc, field) the operation with the greatest `(hlc, device, id)` wins (last-writer-wins).
- `merge` must be commutative, associative and idempotent. Receiving the same op twice, or ops in any order,
  must give identical state. Every one of these laws has a fast-check property test.

## Code rules
- Pure functions in `packages/afterlife/src/core/*` — no DOM, no IndexedDB, no `Date.now()` calls inside (inject time).
- Side effects live in `store/`, `sync/` and `react/` only.
- No `any`. Export types from `packages/afterlife/src/index.ts`.
- Never put secrets in code. Server tokens come from environment variables (`BLOB_READ_WRITE_TOKEN`).
- Accessibility: every interactive element is keyboard reachable, has a label, and respects `prefers-reduced-motion`.

## Commands
- `npm test` — run kit tests (unit + property-based).
- `npm run dev:ledger` / `npm run dev:rollcall` — run an app.
- `npm run build` — build both apps.
