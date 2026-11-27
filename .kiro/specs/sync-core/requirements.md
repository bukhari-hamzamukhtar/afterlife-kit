# Requirements: sync-core

## Introduction
The sync core is the heart of Afterlife Kit. It records every change as an operation, stores operations on the
device, rebuilds app state from them, and exchanges them with other devices through a relay. It must keep working
with no network and must never lose or scramble data when devices reconnect in any order.

## Requirement 1: Hybrid Logical Clock

**User story:** As a kit developer, I want every operation to carry a clock value that orders events across devices,
so that "latest change wins" is meaningful even when device clocks disagree.

### Acceptance criteria
1. WHEN a device creates a local event THE SYSTEM SHALL produce an HLC strictly greater than every HLC the device has
   produced or received before.
2. WHEN a device receives a remote HLC THE SYSTEM SHALL advance its clock so that its next HLC is greater than the
   remote one.
3. THE SYSTEM SHALL encode an HLC as a fixed-width string such that lexicographic order equals clock order.
4. WHEN an encoded HLC is decoded THE SYSTEM SHALL return the original physical time, counter and node.
5. IF the physical clock jumps backwards THEN THE SYSTEM SHALL still produce increasing HLCs.

## Requirement 2: Operations and merge

**User story:** As a shopkeeper using two phones, I want both phones to end up with the same ledger no matter which
one syncs first, so that I never argue with my own records.

### Acceptance criteria
1. THE SYSTEM SHALL represent each change as an operation `{ id, hlc, device, collection, doc, field, value }`.
2. WHEN two operations target the same collection, doc and field THE SYSTEM SHALL keep the value of the operation
   with the greater `(hlc, device, id)` tuple.
3. WHEN the same set of operations is applied in any order THE SYSTEM SHALL produce identical state.
4. WHEN an operation is applied more than once THE SYSTEM SHALL produce the same state as applying it once.
5. WHEN a document's `_deleted` field is `true` THE SYSTEM SHALL exclude it from collection queries.
6. WHEN a deleted document later receives a newer `_deleted = false` operation THE SYSTEM SHALL show it again.

## Requirement 3: Local store

**User story:** As a tutor in a basement classroom, I want marking attendance to work instantly with no signal,
so that I can keep teaching.

### Acceptance criteria
1. WHEN the app writes a change THE SYSTEM SHALL persist the operation to IndexedDB and update in-memory state
   without any network request.
2. WHEN the app starts THE SYSTEM SHALL rebuild state from the stored operations before rendering data.
3. THE SYSTEM SHALL track which local operations have not yet been accepted by the relay (the outbox).
4. WHEN state changes THE SYSTEM SHALL notify subscribers so that the UI re-renders.

## Requirement 4: Sync

**User story:** As a user, I want my changes to reach my other devices as soon as any connection appears, without
pressing a button.

### Acceptance criteria
1. WHEN the device is online and the outbox is not empty THE SYSTEM SHALL push outbox operations to the relay.
2. WHEN the relay accepts a push THE SYSTEM SHALL remove those operations from the outbox.
3. WHEN the device is online THE SYSTEM SHALL periodically pull operations it has not seen and merge them.
4. WHEN the browser fires an `online` event THE SYSTEM SHALL sync immediately.
5. IF a push or pull fails THEN THE SYSTEM SHALL keep the outbox intact and retry with backoff.
6. WHEN two tabs of the same app are open THE SYSTEM SHALL share new operations between them via BroadcastChannel.
7. THE SYSTEM SHALL expose a sync status of `offline`, `syncing`, `synced` or `error`, plus the outbox size.

## Requirement 5: Spaces and sharing

**User story:** As a shop owner, I want to link my helper's phone to my ledger by scanning a code, without accounts.

### Acceptance criteria
1. WHEN the app first starts THE SYSTEM SHALL create a random space id of at least 128 bits.
2. WHEN the app is opened with `?space=<id>` THE SYSTEM SHALL join that space and keep it for future launches.
3. THE SYSTEM SHALL scope all relay reads and writes to the current space.

## Requirement 6: Relay

**User story:** As a kit developer, I want a tiny serverless relay I can deploy for free.

### Acceptance criteria
1. WHEN the relay receives a valid push THE SYSTEM SHALL store the batch under the space with a server-time key.
2. WHEN the relay receives a pull with a cursor THE SYSTEM SHALL return batches stored after (cursor − overlap window)
   and a new cursor.
3. IF a request has an invalid space id or malformed operations THEN THE SYSTEM SHALL reject it with status 400.
4. THE SYSTEM SHALL reject pushes larger than 500 operations or 256 KB.
