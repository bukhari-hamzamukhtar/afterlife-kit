# Implementation tasks: sync-core

- [x] 1. Implement core/hlc.ts
  - [x] 1.1 Define Hlc type and tick/receive/encode/decode functions
  - [x] 1.2 Write test/hlc.property.test.ts with fast-check properties 1-3

- [x] 2. Implement core/ops.ts
  - [x] 2.1 Define Op type and compareOps/validateOp functions
  - [x] 2.2 Write unit tests for ops.ts (compareOps, validateOp)

- [x] 3. Implement core/merge.ts
  - [x] 3.1 Define State type and applyOp/materialize/mergeStates/docsOf functions
  - [x] 3.2 Write test/merge.property.test.ts with fast-check properties 4-8

- [x] 4. Implement core/ids.ts
  - [x] 4.1 Implement unique id generation (UUID v4 or similar)

- [x] 5. Implement store/
  - [x] 5.1 IndexedDB setup (ops, outbox, meta stores)
  - [x] 5.2 createStore function with ready, put, remove, query, get, subscribe, ingest, outbox, ack

- [x] 6. Implement sync/
  - [x] 6.1 RelayAdapter interface and httpRelay adapter
  - [x] 6.2 createSyncEngine with push/pull, backoff, status
  - [x] 6.3 tabChannel for BroadcastChannel sharing

- [x] 7. Implement server/relay.ts
  - [x] 7.1 handleSync POST (push) with validation
  - [x] 7.2 handleSync GET (pull) with cursor and overlap window

- [x] 8. Implement react hooks
  - [x] 8.1 useCollection, useDoc, useSyncStatus
  - [x] 8.2 UI components (Wisp, GhostModeBanner, PageTransition, ShareSpace)

- [x] 9. Correctness properties 9-10
  - [x] 9.1 test/store.test.ts using fake-indexeddb
  - [x] 9.2 test/convergence.property.test.ts for property 9 (random offline interleavings, skewed clocks, 3 replicas)
  - [x] 9.3 test/relay.property.test.ts for property 10
- [x] 10. Review fixes found by property tests
  - [x] 10.1 Property 1b (HLC receive must exceed the remote clock) failed with counterexample
        local={ms:0,c:0}, remote={ms:1,c:0}, now=0. Fixed `receive` to the standard HLC rule. _Requirements: 1.2_
  - [x] 10.2 Property 9 failed: with pull cursors keyed by op HLC, a replica whose clock was 3 ms behind had its
        late-pushed ops skipped by other replicas forever. Relay now keys batches by server arrival time with an
        overlap window, per design.md. _Requirements: 4.3, 6.1, 6.2_
  - [x] 10.3 Store advances its clock past every stored and ingested op (`receive`), writes each put in a single
        IndexedDB transaction, and validates remote ops. _Requirements: 1.2, 3.1, 4.3_
  - [x] 10.4 Sync engine: status is referentially stable, outbox pushed in chunks of 500, `online` event resync,
        exponential backoff capped at 60 s, persisted cursor. _Requirements: 4.1–4.5, 4.7_
