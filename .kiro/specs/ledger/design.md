# Design: Ledger After Dark

## Overview

The pure parts of Ledger After Dark live in `apps/ledger/src/channels.ts` and `apps/ledger/src/strings.ts`. The balance arithmetic lives inside React components (`App.tsx`, `HomeScreen`, `CustomerScreen`), so it is pinned by the end-to-end checks rather than by unit properties.

## API contract

### `apps/ledger/src/channels.ts`

```ts
export interface Channel {
  id: string;
  name: string;
  color: string;
  glyph: string;
  link: (phone: string, text: string) => string | null;
  open?: string;
}

export const CHANNELS: Record<string, Channel>;

// LangCode is imported from @afterlife/kit: "en" | "es" | "pt" | "fr" | "ar" | "hi" | "ur" | "id" | "sw" | "zh"

export const POPULAR: Record<LangCode, string[]>;
```

### Deep-link formats

| channel id | what link(phone, text) returns | message parameter |
|---|---|---|
| whatsapp | `https://wa.me/<digits>?text=<text>` | `text` |
| sms | `sms:+<digits><separator>body=<text>` | `body` |
| telegram | `https://t.me/share/url?url=%20&text=<text>` | `text` |
| viber | `viber://forward?text=<text>` | `text` |
| line | `https://line.me/R/share?text=<text>` | `text` |
| wechat | `null` (opens `weixin://`) | — |
| messenger | `null` (opens `fb-messenger://`) | — |
| email | `mailto:?subject=Reminder&body=<text>` | `body` |

Notes:
- For sms, the separator before body is "&" on iOS and "?" elsewhere.
- The sms phone part is "+" followed by <digits>, or empty when the phone has no digits.

### `apps/ledger/src/strings.ts`

```ts
export type StringKey = keyof typeof en;

export function useT(): (key: StringKey, vars?: Record<string, string>) => string;

export function reminderIn(lang: LangCode, vars: { name: string; shop: string; amount: string }): string;
```

## Correctness properties

1. **L1: Message placeholders resolved** — for every language and any name, shop and amount that contain no braces, `reminderIn` returns text that contains the name, the shop and the amount, and no `{name}`, `{shop}` or `{amount}` placeholder remains. _7, 8.1_
2. **L2: Channel URL decodes cleanly** — for every channel whose `link` returns a URL, and any phone and any text, decoding the URL's message parameter gives back exactly the text. That parameter is `text` for whatsapp, telegram, viber and line, and `body` for sms and email. _8.1, 8.3_
3. **L3: Phone digits preserved** — for whatsapp, the path after `https://wa.me/` is exactly the digits of the phone, in order; for sms, the part between `sms:` and the separator is "+" followed by the digits of the phone in order, or empty when the phone has no digits. _8.3_
4. **L4: Popular channels exist** — every id listed in `POPULAR` for every language exists in `CHANNELS`, and every language lists at least one channel. _8.1_
5. **L5: Fallback open URL** — every channel whose `link` returns `null` has an `open` URL. _6.2, 8.2_
