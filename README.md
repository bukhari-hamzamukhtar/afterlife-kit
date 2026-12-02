<div align="center">

<img src="apps/ledger/public/icon.svg" width="96" alt="Wisp, the Afterlife Kit ghost" />

# Afterlife Kit

**An open-source skeleton for apps that keep living when the network dies.**

Write on the device first. Keep working through dead networks and blackouts.
Sync safely when a signal returns, on any number of phones, in any order.

**[▶ Watch the demo (2:59)](https://youtu.be/F-FMYoNCjO4)** · [Ghost Trail](https://afterlife-trail.vercel.app) · [Ledger After Dark](https://afterlife-ledger.vercel.app) · Built with [Kiro](https://kiro.dev) for Kiroween 2026 (Skeleton Crew)

<a href="https://youtu.be/F-FMYoNCjO4"><img src="docs/demo.jpg" width="860" alt="From the demo: Maya is 40 minutes past due, and Mom's phone at home draws her search ring from her last signed check-in" /></a>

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
| `react/` | `useCollection`, `useDoc`, `useMutate`, `useSyncStatus`, `useSpaces` hooks + UI kit: Ghost Mode banner, sync pill, QR device-linking, a space sheet (switch, rename, delete), disposable practice spaces, a spotlight tour, light/dark theme, sheets, page transitions, jump-scare transitions and alarms, and a swappable mascot slot |

An app built on the kit is just **a schema, some screens, a theme and some copy.** No sync code.

## Two apps from one skeleton

### 1. Ledger After Dark (`apps/ledger`)
A credit ledger for small shops. Customers, credit given, payments received, live balances and
monthly collection. Snap a **photo of the receipt** on any entry (compressed on-device, synced like everything else).
**Reminders** go out through SMS/iMessage, WhatsApp, Telegram, Viber, LINE, WeChat, Messenger or email, written in the
customer's language: the app ships in 10 languages (English, Spanish, Portuguese, French, Arabic, Hindi, Urdu,
Indonesian, Swahili, Chinese), and Arabic and Urdu flip the whole UI right-to-left. Link a helper's phone with a QR code;
both can write offline and the books still agree. Every visit opens a fresh practice shop with a six-card tour,
in all 10 languages.

### 2. Ghost Trail (`apps/trail`)
Safety check-ins for groups in places with no signal: hikers, field teams, search volunteers.

**Try it in a minute.** Every visit opens a fresh practice trip on Mount Rainier (real terrain, made-up hikers,
every time relative to now) with a skippable eight-card tour. The yellow **+** beside the trip name lists your
trips: open, rename or delete one, import another fresh practice trip, or replay the tour.

- **Plan on a real map.** Locate yourself, draw the trip's boundary on a MapLibre topo map, and lock it: every tile
  inside (zoom 11–16) is downloaded into the PWA cache, so the map works with zero bars. Tap the map to drop
  checkpoints with ETAs. The map tab then crops to that area and supports a GPU night mode.
- **Conditions beside the map.** Local time, a sunset arc with daylight left, and an Open-Meteo forecast (temperature,
  wind, 6-hour rain) cached per trip, so it survives offline.
- **Friends, not impersonation.** Each phone forges its own ECDSA P-256 key. Your id *is* `SHA-256(public key)`, so
  nobody can check in as you: every check-in and live-location ping is signed, and forged ones are rejected on every
  phone. Add friends by QR or link and pull them into a trip.
- **Arrival times that know the terrain.** Drop a campfire and Ghost Trail reads the ground: its elevation, and the
  elevation every ~100 m along the way from the last campfire (Copernicus DEM via Open-Meteo, saved with the trip so
  it works offline). A published hiking-speed model (Wood et al., PLOS ONE 2023) turns that profile into a walking
  time and pre-fills the arrival. On the sample trip, 0.7 km up to Ridge Hut climbs 249 m: about 56 minutes, not 9.
  The Map tab draws the whole route's elevation as a trail profile: flat in 2D, or as a 3D ridge you can drag to turn,
  with every hiker standing on it as a stickman in their colour where they were last seen.

  <img src="docs/trail-profile.jpg" width="620" alt="The sample trip's trail profile in 2D and as a 3D ridge, with the party as stickmen where they were last seen" />

- **A grace window that fits the leg.** Instead of a flat 15 minutes, each leg gets the larger of 10 minutes and the
  model's published average error (23.68%) of its walking time: patient on a long climb, quick on a short flat
  stretch. Arrive late at one campfire and the next deadline moves with you.
- **Check in offline** with GPS and a photo ("OK", "need help", "turned back"). Miss your grace window and you turn
  **overdue**: a bat swarm and a red alarm on every phone that has synced, including the emergency contact's at
  home. Every check-in spreads whenever *any* phone in the party catches a signal.
- **The search ring.** When someone is overdue, every phone draws how far they could have walked since their last
  *signed* position (what search-and-rescue planners call the theoretical search area), growing about 77 m a minute.
  Because positions are signed, nobody can fake where the ring starts.

The safety rules are pure modules with 39 fast-check and unit tests (`apps/trail/test`), including a suite written
only from the requirements' wording ([why](KIRO.md#the-spec-skeptic)).

### Shared Halloween layer
Interactive decor (spiders you can pull, candles you blow out, ghosts, lanterns, graves, eyes in the dark), jump-scare
page transitions with a rotating cast, and a sound engine that synthesizes every effect live with Web Audio
(no audio files).

### Two apps, one kit
Same storage, sync, relay, spaces, practice data, guided tour, Ghost Mode, share links, theming and transitions. Different domain, data model,
screens, mascot (Wisp the ghost vs. Nyx the bat), typeface, palette and jump-scare. Both have light and dark modes,
a desktop layout, and multiple spaces (shops / trips) per device.

## Run it

```bash
npm install
npm test               # 68 unit + fast-check property tests (27 kit + 40 Ghost Trail + 1 Ledger)
npm run dev:ledger     # http://localhost:5173
npm run dev:trail      # http://localhost:5174
```

Deploy each app to Vercel with its root directory set to `apps/<name>` and a Vercel Blob store connected
(this provides `BLOB_READ_WRITE_TOKEN`). Without the relay, the apps still work fully offline on one device.

## A Kiro Crew app: Afterlife Watch

[Afterlife Watch](https://github.com/bukhari-hamzamukhtar/afterlife-watch), started on 2 December 2026 in its own repository, brings Ghost Trail's deadline rules (grace windows that fit each leg, late arrivals that push the next deadline back, the help and turned-back states, and the search ring) to an always-on personal agent in Kiro Crew. You tell your Crew your route. It notices a check-in that never came, even when your phone is dead, and alerts your family's Discord, Slack or ntfy chat. The owner gets the same alerts in Kiro Crew's notification bell.

## How Kiro built this

See [`.kiro/`](.kiro): steering docs, four specs (`sync-core`, `ghost-trail`, `practice-tour` and `ledger`: requirements in EARS, designs with
correctness properties, tasks), custom agents (`spec-implementer` for least-privilege headless runs, `spec-skeptic` for
properties written from requirements with no access to the code, `spec-writer` to document shipped code, `docs-writer` to
update KIRO.md and README.md, `live-scout` to walk deployed apps in an isolated browser), and hooks that run the property tests on save,
typecheck before the agent stops, block secrets, guard the skeleton/app boundary and call the skeptic when
requirements change. The full write-up is in [KIRO.md](KIRO.md).

## Related work, and what is new here

| Area | Builds on | What Afterlife Kit adds |
| --- | --- | --- |
| Local-first software | Kleppmann, Wiggins, van Hardenberg & McGranaghan, *Local-first software*, Onward! 2019 | A small kit that ships offline-first, multi-device and longevity as defaults, proven by two unrelated apps that reuse it unchanged |
| Ordering events | Kulkarni et al., *Logical Physical Clocks* (hybrid logical clocks), OPODIS 2014 | The receive rule pinned down by a property test (bug 1 in KIRO.md) |
| Sync with untrusted peers | Kleppmann, *Making CRDTs Byzantine Fault Tolerant*, PaPoC 2022 | Its identity half on a phone browser: ids are hashes of public keys, and every check-in and ping is signed and checked on every phone |
| Self-certifying names | Mazières et al., *Separating key management from file system security* (SFS), SOSP 1999 | Member id = SHA-256(public key), checked before every signature |
| Local-first access control | Ink & Switch, *Keyhive* (capabilities and end-to-end encryption for local-first data) | A minimal, shippable version for one trip: membership by signed key, no server to trust |
| Hiking speed | Tobler 1993; Wood, Mackaness, Simpson & Armstrong, PLOS ONE 18(12) e0295848, 2023 | The model runs on the phone over a real elevation profile, and its published error becomes the grace window |
| Search and rescue | Adams et al., *Search is a time-critical event*, Wilderness & Environmental Medicine 2007 (99% of people found alive were found within 51 hours) | An alarm minutes after a missed window, and a search ring from the last signed position |
| Testing AI-written code | He et al., arXiv 2506.18315, 2025 (tests by the same model share its blind spots); Bose, FSE Companion 2025; X-PBT, ICML 2026 | The `spec-skeptic` agent: properties from the requirement text, no read access to the code. It caught a metres-vs-kilometres bug the implementation's own tests could not see |
| Who it is for | ITU, *Facts and Figures 2025*: 2.2 billion people offline, 96% of them in low- and middle-income countries | Apps that treat the network as optional |

## Credits

Map data © OpenStreetMap contributors, SRTM; map style © OpenTopoMap (CC-BY-SA). Weather by Open-Meteo.
Elevation: Copernicus DEM GLO-90 via the Open-Meteo Elevation API. Hiking-speed model: Wood et al. (2023), PLOS ONE.
Demo video voices: ElevenLabs. Music and sound effects: original.

## License

MIT
