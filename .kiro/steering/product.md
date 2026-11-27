---
inclusion: always
---

# Product: Afterlife Kit

Afterlife Kit is an open-source skeleton for **offline-first web apps that keep living when the network dies**.
Data is written to the device first, the app keeps working through dead networks and power cuts, and every
change syncs safely when a connection comes back — on any number of devices, in any order.

## Who it is for
- Builders who make small tools for communities with unreliable internet (load-shedding, mobile data that drops,
  rural areas, basements, markets).
- The end users of those tools: shopkeepers, hikers and field teams, small organisations. They are not technical,
  they often use cheap Android phones, and they cannot lose data.

## The two proof apps (Skeleton Crew)
1. **Ledger After Dark** (`apps/ledger`) — a credit ledger for small shopkeepers: customers, money given
   on credit, payments received, balance per customer, a WhatsApp reminder.
2. **Ghost Trail** (`apps/trail`) — safety check-ins for groups in places with no signal: checkpoints with ETAs,
   offline GPS check-ins, a tile-free field map, and an overdue alarm that reaches an emergency contact at home.

Both apps are built only from the public API of `packages/afterlife`. If an app needs something the kit does not
offer, add it to the kit in a generic way — never fork kit logic into an app.

## Product principles
- **Local first, always.** A write must succeed instantly with no network. Never show a spinner for a local write.
- **Never lose data.** Merging must be deterministic and convergent. Two devices that have seen the same set of
  changes must show exactly the same state.
- **Spooky, but easy.** The theme is a friendly ghost ("Wisp") who explains what is happening: offline is
  "Ghost Mode", syncing is "summoning", conflicts are resolved quietly. The joke never hides the next action.
- **Plain language.** Labels a shopkeeper understands. No jargon such as "CRDT" in the UI.
- **Small and fast.** Works on a low-end phone, installable as a PWA, no account or login needed.

## The two apps must feel different
They share the kit, not a template. Each app brings its own mascot through the kit's mascot slot (Wisp the ghost for
Ledger, Nyx the bat for Ghost Trail), its own display font, palette (dark and light), screens and jump-scare character.
If a reviewer could swap the two apps' colours and not notice, the skeleton has failed.
