# Tasks: Ledger After Dark

## Group 1 — property tests (no reading of `apps/ledger/src`)

- [x] **T1.1 (L1)** — In `apps/ledger/test/reminders.property.test.ts`, for every language and arbitrary strings without braces, check that the reminder contains the name, shop and amount, with no placeholders remaining.
- [x] **T1.2 (L2)** — In `apps/ledger/test/channels.property.test.ts`, for every channel with a URL and arbitrary phone/text, decode the URL's message parameter and verify it equals the original text.
- [x] **T1.3 (L3)** — In `apps/ledger/test/channels.property.test.ts`, for whatsapp, the path after `https://wa.me/` is exactly the digits of the phone; for sms, the phone part is "+" followed by the digits, or empty when there are none.
- [x] **T1.4 (L4)** — In `apps/ledger/test/channels.property.test.ts`, verify every id in `POPULAR[lang]` exists in `CHANNELS`, and every language lists at least one channel.
- [x] **T1.5 (L5)** — In `apps/ledger/test/channels.property.test.ts`, confirm every channel whose `link` is `null` has an `open` URL.

The properties were written by the spec-skeptic agent without reading `apps/ledger/src`, and `npm test -w ledger` passes (3 files, 7 tests).

## Group 2 — end-to-end checks

- [ ] **T2.1 (Requirements 3–4)** — Through the live app, create a customer with credits and payments on two linked phones, verify the balances and totals match on both after sync.
- [ ] **T2.2 (Requirements 1–2)** — Add and delete customers, add and delete entries, verify the ledger lines and balance update instantly and correctly.
- [ ] **T2.3 (Requirements 6–10)** — Import practice data, verify entries are recent, open the tour, check all six cards highlight the expected controls, skip and replay.
