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

- [ ] 5. Implement store/
  - [ ] 5.1 IndexedDB setup (ops, outbox, meta stores)
  - [ ] 5.2 createStore function with ready, put, remove, query, get, subscribe, ingest, outbox, ack

- [ ] 6. Implement sync/
  - [ ] 6.1 RelayAdapter interface and httpRelay adapter
  - [ ] 6.2 createSyncEngine with push/pull, backoff, status
  - [ ] 6.3 tabChannel for BroadcastChannel sharing

- [ ] 7. Implement server/relay.ts
  - [ ] 7.1 handleSync POST (push) with validation
  - [ ] 7.2 handleSync GET (pull) with cursor and overlap window

- [ ] 8. Implement react hooks
  - [ ] 8.1 useCollection, useDoc, useSyncStatus
  - [ ] 8.2 UI components (Wisp, GhostModeBanner, PageTransition, ShareSpace)