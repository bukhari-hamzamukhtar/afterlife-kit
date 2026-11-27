# Design: sync-core

## Overview
```
 UI (React hooks) ──write──▶ Store ──append──▶ IndexedDB (ops, outbox, meta)
        ▲                     │
        └──subscribe──────────┤ materialize(ops) = State
                              ▼
                         SyncEngine ──push/pull──▶ Relay (/api/sync) ──▶ Vercel Blob
                              │
                              └──BroadcastChannel──▶ other tabs
```
Everything the user sees is `materialize(allOps)`. Sync only moves operations around; it never edits state directly.
Because `merge` is a join (commutative, associative, idempotent), moving ops in any order, with duplicates, converges.

## Components

### core/hlc.ts
- `type Hlc = { ms: number; counter: number; node: string }`
- `tick(clock, nowMs): Hlc` — local event. `ms = max(clock.ms, nowMs)`; counter resets to 0 if ms advanced, else +1.
- `receive(clock, remote, nowMs): Hlc` — standard HLC receive rule.
- `encode(h)`: `ms` as 15-digit zero-padded decimal, `counter` as 5-digit zero-padded decimal, then node:
  `"000001732800000-00042-<node>"`. `decode` reverses it.
- Counter overflow (>99999) throws.

### core/ops.ts
- `type Op = { id: string; hlc: string; device: string; collection: string; doc: string; field: string; value: Json }`
- `compareOps(a, b)`: compare `hlc`, then `device`, then `id` (string order).
- `validateOp(x): x is Op` — shape check used by the relay and by pull.

### core/merge.ts
- `type State = Map<collection, Map<doc, Map<field, { value, op }>>>` (op = winning op key tuple).
- `applyOp(state, op): State` — keeps the winner per field.
- `materialize(ops): State` — fold `applyOp` over ops.
- `mergeStates(a, b): State` — field-wise winner. Used in property tests to state the join laws.
- `docsOf(state, collection)`: documents as plain objects `{ id, ...fields }`, excluding `_deleted === true`.

### store/ (IndexedDB via `idb`)
- Object stores: `ops` (key `id`), `outbox` (key `id`), `meta` (`device`, `space`, `clock`, `cursor`).
- `createStore({ name, now })` → `{ ready, put(collection, doc, fields), remove(collection, doc), query(collection),
  get(collection, doc), subscribe(fn), ingest(ops), outbox(), ack(ids) }`.
- `put` creates one op per field, ticking the clock for each, writes ops + outbox in one transaction, then applies them.

### sync/
- `RelayAdapter` interface: `push(space, ops): Promise<void>`, `pull(space, cursor): Promise<{ ops, cursor }>`.
- `httpRelay(baseUrl)` implements it with `fetch`.
- `createSyncEngine({ store, relay, space, intervalMs = 15000 })`: on start, on `online`, on local write (debounced
  500 ms) and on interval: push outbox in chunks of ≤ 500, ack, then pull and `ingest`. Backoff on failure: 2s, 4s,
  8s… capped at 60s. Status is an observable.
- `tabChannel(name)`: BroadcastChannel that forwards newly written ops to other tabs, which `ingest` them.

### server/relay.ts
- `handleSync(request, blob)` where `blob` is `{ put, list }` (injected, so it is testable with an in-memory fake).
- `POST { space, ops }` → validate → `put("spaces/<space>/<serverMs 15 digits>-<random>.json", JSON)`.
- `GET ?space&cursor` → list prefix `spaces/<space>/`, keep keys whose time part ≥ cursorMs − 120000 (overlap window
  absorbs clock skew between serverless instances; duplicates are harmless because merge is idempotent), fetch them,
  return `{ ops, cursor: newestKeyMs }`.
- Space id format: 22–64 chars of `[A-Za-z0-9_-]`.

## Correctness properties (fast-check)
1. **HLC monotonic:** for any sequence of `tick`/`receive` calls with arbitrary (even decreasing) `nowMs`, every
   produced HLC is strictly greater than the previous one. _Validates 1.1, 1.2, 1.5._
2. **HLC encoding order-preserving:** for any two HLCs `a`, `b`: `compare(a, b)` has the same sign as
   `encode(a) < encode(b)`. _Validates 1.3._
3. **HLC round-trip:** `decode(encode(h))` equals `h`. _Validates 1.4._
4. **Order independence:** for any list of ops and any permutation of it, `materialize` gives equal states. _2.3._
5. **Idempotence:** `materialize(ops ++ ops) == materialize(ops)`; `mergeStates(s, s) == s`. _2.4._
6. **Join laws:** `mergeStates` is commutative and associative. _2.3._
7. **Last-writer-wins:** for any ops on one field, the visible value equals the value of the maximal op by
   `compareOps`. _2.2._
8. **Tombstones:** a doc is visible iff its winning `_deleted` value is not `true`. _2.5, 2.6._
9. **Convergence via sync:** two simulated replicas exchanging random subsets of ops through an in-memory relay, in
   any order with duplicates, end in equal state once both have pulled everything. _4.1–4.3._
10. **Relay validation:** any malformed body is rejected with 400 and nothing is stored. _6.3._

## Error handling
- Network errors never surface as blocking dialogs; they set status `error` and Wisp shows a calm message.
- A corrupt op from the relay is skipped (validated with `validateOp`) and counted, never thrown into the UI.

## Public API contract (the React layer in src/react is already written against this — match it exactly)

```ts
// core/types.ts
export type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
export type Doc<T extends Record<string, Json> = Record<string, Json>> = T & { id: string };

// store/store.ts
export interface Store {
  ready: Promise<void>;               // resolves after ops are loaded from IndexedDB and state is materialized
  device: string;                     // stable per-database device id (persisted in meta)
  put(collection: string, doc: string, fields: Record<string, Json>): Promise<Op[]>;
  remove(collection: string, doc: string): Promise<Op[]>;          // sets _deleted = true
  query(collection: string): Doc[];                                  // excludes deleted docs
  get(collection: string, doc: string): Doc | undefined;             // undefined if deleted
  subscribe(fn: () => void): () => void;                             // arrow-bound, safe to pass unbound
  version(): number;                                                 // arrow-bound; increments on every change
  onLocalOps(fn: (ops: Op[]) => void): () => void;                   // fires after a local put/remove
  ingest(ops: Op[]): Promise<number>;                                // remote ops; skips invalid/known; returns # new
  outbox(): Op[];                                                    // local ops not yet acked by the relay
  pendingCount(): number;
  ack(ids: string[]): Promise<void>;
  getMeta(key: string): Promise<Json | undefined>;
  setMeta(key: string, value: Json): Promise<void>;
  close(): void;
}
export function createStore(opts: { name: string; now: () => number; idb?: IDBFactory }): Store;

// sync/engine.ts
export type SyncState = "offline" | "syncing" | "synced" | "error";
export interface SyncStatus { state: SyncState; pending: number; lastSyncedAt: number | null }
export interface SyncEngine {
  start(): void; stop(): void;
  nudge(): void;                      // debounced (500 ms) sync after a local write
  syncNow(): Promise<void>;
  status(): SyncStatus;               // arrow-bound; same object reference until something changes
  subscribe(fn: () => void): () => void;  // arrow-bound
}
export function createSyncEngine(opts: {
  store: Store; relay: RelayAdapter; space: string;
  intervalMs?: number; isOnline?: () => boolean; now?: () => number;
}): SyncEngine;

// sync/relay.ts
export interface RelayAdapter {
  push(space: string, ops: Op[]): Promise<void>;
  pull(space: string, cursor: number): Promise<{ ops: Op[]; cursor: number }>;
}
export function httpRelay(url: string): RelayAdapter;           // GET url?space&cursor, POST url {space, ops}
export function memoryRelay(): RelayAdapter;                     // for tests: in-memory, same overlap semantics

// sync/tabs.ts
export function tabChannel(name: string, store: Store): { close(): void }; // no-op if BroadcastChannel missing

// sync/space.ts
export function isValidSpace(s: string): boolean;                // 22-64 chars of [A-Za-z0-9_-]
export function resolveSpace(app: string): string;               // ?space= wins (then removed from the URL via
                                                                 // history.replaceState); else localStorage
                                                                 // "afterlife:<app>:space"; else new id. Persists it.

// server/relay.ts  (import path "@afterlife/kit/server")
export interface BlobLike {
  put(key: string, body: string): Promise<void>;
  list(prefix: string): Promise<string[]>;                       // keys
  get(key: string): Promise<string>;
}
export function handleSync(req: Request, blob: BlobLike, now?: () => number): Promise<Response>;
export function createSyncHandler(blob?: BlobLike): (req: Request) => Promise<Response>;
// default BlobLike is built from @vercel/blob (put with access "public", addRandomSuffix false; list with prefix and
// pagination; get by fetching the blob url). Responses are JSON with CORS headers.
```

`src/index.ts` re-exports: everything above except the server, plus `newId` from core/ids, and all of `src/react/*`.
