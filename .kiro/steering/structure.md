---
inclusion: always
---

# Repository structure

```
packages/afterlife/          the skeleton kit (the reusable part)
  src/core/                  pure logic: hlc.ts, ops.ts, merge.ts, ids.ts
  src/store/                 IndexedDB persistence + in-memory materialized view
  src/sync/                  sync engine, relay HTTP adapter, BroadcastChannel adapter
  src/server/                relay handler used by each app's api/sync.ts
  src/react/                 hooks (useCollection, useDoc, useSyncStatus) and UI (Wisp, GhostModeBanner,
                             PageTransition, ShareSpace)
  src/theme/                 base CSS tokens; apps override tokens, never component internals
  test/                      vitest unit tests and fast-check property tests
apps/ledger/                 App 1: Ledger After Dark (credit ledger)
apps/trail/                  App 2: Ghost Trail (group safety check-ins)
.kiro/                       steering, specs and hooks used to build this repo
```

## Conventions
- One component per file, PascalCase file names for components, camelCase for modules.
- An app contains only: its schema (collections and field types), its screens, its theme tokens, its copy.
- Tests live in `packages/afterlife/test/` and are named `<module>.test.ts` or `<module>.property.test.ts`.
