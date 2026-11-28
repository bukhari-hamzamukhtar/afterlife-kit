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
hikers and field teams) work through daily power cuts and patchy mobile data. Most web apps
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
A credit ledger for small shops. Customers, credit given, payments received, live balances and
monthly collection. Snap a **photo of the receipt** on any entry (compressed on-device, synced like everything else).
**Reminders** go out through SMS/iMessage, WhatsApp, Telegram, Viber, LINE, WeChat, Messenger or email, written in the
customer's language: the app ships in 10 languages (English, Spanish, Portuguese, French, Arabic, Hindi, Urdu,
Indonesian, Swahili, Chinese), and Arabic and Urdu flip the whole UI right-to-left. Link a helper's phone with a QR code;
both can write offline and the books still agree.

### 2. Ghost Trail (`apps/trail`)
Safety check-ins for groups in places with no signal: hikers, field teams, search volunteers.

- **Plan on a real map.** Locate yourself, draw the trip's boundary on a MapLibre topo map, and lock it: every tile
  inside (zoom 11–16) is downloaded into the PWA cache, so the map works with zero bars. Tap the map to drop
  checkpoints with ETAs. The map tab then crops to that area and supports a GPU night mode.
- **Conditions beside the map.** Local time, a sunset arc with daylight left, and an Open-Meteo forecast (temperature,
  wind, 6-hour rain) cached per trip, so it survives offline.
- **Friends, not impersonation.** Each phone forges its own ECDSA P-256 key. Your id *is* `SHA-256(public key)`, so
  nobody can check in as you: every check-in and live-location ping is signed, and forged ones are rejected on every
  phone. Add friends by QR or link and pull them into a trip.
- **Check in offline** with GPS and a photo ("OK", "need help", "turned back"). Miss the next checkpoint's ETA by 15
  minutes and you turn **overdue**: a bat swarm and a red alarm on every phone that has synced, including the
  emergency contact's at home. Every check-in spreads whenever *any* phone in the party catches a signal.

The overdue and identity rules are pure modules with 16 fast-check properties (`apps/trail/test`).

### Shared Halloween layer
Interactive decor (spiders you can pull, candles you blow out, ghosts, lanterns, graves, eyes in the dark), jump-scare
page transitions with a rotating cast, and a sound engine that synthesizes every effect live with Web Audio
(no audio files).

### Two apps, one kit
Same storage, sync, relay, spaces, Ghost Mode, share links, theming and transitions. Different domain, data model,
screens, mascot (Wisp the ghost vs. Nyx the bat), typeface, palette and jump-scare. Both have light and dark modes,
a desktop layout, and multiple spaces (shops / trips) per device.

## Run it

```bash
npm install
npm test               # 40 unit + fast-check property tests (kit + Ghost Trail)
npm run dev:ledger     # http://localhost:5173
npm run dev:trail      # http://localhost:5174
```

Deploy each app to Vercel with its root directory set to `apps/<name>` and a Vercel Blob store connected
(this provides `BLOB_READ_WRITE_TOKEN`). Without the relay, the apps still work fully offline on one device.

## How Kiro built this

See [`.kiro/`](.kiro): steering docs, two specs (`sync-core` and `ghost-trail`: requirements in EARS, designs with
correctness properties, tasks), and hooks that run the property tests on save, typecheck before the agent stops, block
secrets, and guard the skeleton/app boundary. The full write-up is in [KIRO.md](KIRO.md).

## Credits

Map data © OpenStreetMap contributors, SRTM; map style © OpenTopoMap (CC-BY-SA). Weather by Open-Meteo.
Demo video voices: ElevenLabs. Music and sound effects: original.

## License

MIT
