<div align="center">

<img src="apps/ledger/public/icon.svg" width="96" alt="Wisp, the Afterlife Kit ghost" />

# Afterlife Kit

**An open-source skeleton for apps that keep living when the network dies.**

Write on the device first. Keep working through dead networks and blackouts.
Sync safely when a signal returns, on any number of phones, in any order.

[Ledger After Dark](https://afterlife-ledger.vercel.app) · [Ghost Trail](https://afterlife-trail.vercel.app) · Built with [Kiro](https://kiro.dev) for Kiroween 2026 (Skeleton Crew)

</div>

---

## Why

Across much of the world, the people who most need small digital tools (corner shopkeepers,
neighbourhood tutors, small schools) work through daily power cuts and patchy mobile data. Most web apps
show a spinner, lose the form, or refuse to open. Afterlife Kit flips the default: **the device is the
source of truth, and the network is optional.**

## What's in the skeleton

| Piece | What it does |
| --- | --- |
| `core/hlc` | Hybrid Logical Clock: orders events across devices even when phone clocks are wrong |
| `core/merge` | Per-field last-writer-wins merge. Commutative, associative, idempotent, proven with property-based tests |
| `store/` | IndexedDB operation log + instant in-memory view. Every write is local and synchronous to the user |
| `sync/` | Outbox, push/pull with backoff, `online`-event resync, cross-tab BroadcastChannel |
| `server/` | A ~100-line stateless relay for Vercel Functions + Vercel Blob. Free tier is enough |
| `react/` | `useCollection`, `useDoc`, `useMutate`, `useSyncStatus`, `useSpaces` hooks + UI kit: Ghost Mode banner, sync pill, QR device-linking, space switcher, light/dark theme, sheets, page transitions, jump-scare transitions and alarms, and a swappable mascot slot |

An app built on the kit is just **a schema, some screens, a theme and some copy.** No sync code.

## Two apps from one skeleton

### 1. Ledger After Dark (`apps/ledger`)
A credit ledger for small shops. Customers, credit given, payments received, live balances,
monthly collection, and a one-tap WhatsApp reminder. Link a helper's phone with a QR code; both can write
offline and the books still agree.

### 2. Ghost Trail (`apps/trail`)
Safety check-ins for groups in places with no signal: hikers, field teams, search volunteers. Plan checkpoints
with ETAs, check in offline with GPS ("OK", "need help", "turned back"), and watch the party's trails on a field
map that needs no tiles or network. Miss a checkpoint by 15 minutes and you turn **overdue**: a bat swarm and a red
alarm on every phone that has synced, including the emergency contact's at home. Every check-in spreads whenever
*any* phone in the party catches a signal.

The overdue rules are a pure module with 10 fast-check properties (`apps/trail/test`).

### Two apps, one kit
Same storage, sync, relay, spaces, Ghost Mode, share links, theming and transitions. Different domain, data model,
screens, mascot (Wisp the ghost vs. Nyx the bat), typeface, palette and jump-scare. Both have light and dark modes,
a desktop layout, and multiple spaces (shops / trips) per device.

## Run it

```bash
npm install
npm test               # unit + fast-check property tests for the sync core
npm run dev:ledger     # http://localhost:5173
npm run dev:trail      # http://localhost:5174
```

Deploy each app to Vercel with its root directory set to `apps/<name>` and a Vercel Blob store connected
(this provides `BLOB_READ_WRITE_TOKEN`). Without the relay, the apps still work fully offline on one device.

## How Kiro built this

See [`.kiro/`](.kiro): steering docs, the `sync-core` spec (requirements in EARS, design with 10 correctness
properties, tasks), and hooks that run the property tests on save, typecheck before the agent stops, block
secrets, and guard the skeleton/app boundary. The full write-up is in [KIRO.md](KIRO.md).

## License

MIT
