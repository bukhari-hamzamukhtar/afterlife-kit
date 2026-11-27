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
- The end users of those tools: shopkeepers, tutors, small schools, field workers. They are not technical,
  they often use cheap Android phones, and they cannot lose data.

## The two proof apps (Skeleton Crew)
1. **Khata After Dark** (`apps/khata`) — a credit ledger ("khata") for small shopkeepers: customers, money given
   on credit, payments received, balance per customer, a WhatsApp reminder.
2. **Roll Call** (`apps/rollcall`) — attendance and monthly fee tracking for tutors and small schools.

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
