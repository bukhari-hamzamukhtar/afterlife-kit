import type { LangCode } from "@afterlife/kit";

/** Messaging apps a shopkeeper can send a reminder through, with deep links that open them pre-filled. */
export interface Channel {
  id: string;
  name: string;
  color: string;
  glyph: string;
  /** Returns a URL that opens the app with the message, or null if the app has no such link (we copy + open instead). */
  link: (phone: string, text: string) => string | null;
  /** URL to open after copying, for apps without a text deep link. */
  open?: string;
}

const enc = encodeURIComponent;
const digits = (p: string) => p.replace(/[^\d]/g, "");
const isIOS = () => typeof navigator !== "undefined" && /iP(hone|ad|od)/.test(navigator.userAgent);

export const CHANNELS: Record<string, Channel> = {
  whatsapp: { id: "whatsapp", name: "WhatsApp", color: "#25d366", glyph: "W", link: (p, t) => `https://wa.me/${digits(p)}?text=${enc(t)}` },
  sms: { id: "sms", name: "SMS / iMessage", color: "#34c759", glyph: "✉", link: (p, t) => `sms:${digits(p) ? "+" + digits(p) : ""}${isIOS() ? "&" : "?"}body=${enc(t)}` },
  telegram: { id: "telegram", name: "Telegram", color: "#2aabee", glyph: "T", link: (_p, t) => `https://t.me/share/url?url=${enc(" ")}&text=${enc(t)}` },
  viber: { id: "viber", name: "Viber", color: "#7360f2", glyph: "V", link: (_p, t) => `viber://forward?text=${enc(t)}` },
  line: { id: "line", name: "LINE", color: "#06c755", glyph: "L", link: (_p, t) => `https://line.me/R/share?text=${enc(t)}` },
  wechat: { id: "wechat", name: "WeChat", color: "#07c160", glyph: "微", link: () => null, open: "weixin://" },
  messenger: { id: "messenger", name: "Messenger", color: "#0084ff", glyph: "M", link: () => null, open: "fb-messenger://" },
  email: { id: "email", name: "Email", color: "#ea8a3a", glyph: "@", link: (_p, t) => `mailto:?subject=${enc("Reminder")}&body=${enc(t)}` },
};

/**
 * What people actually use, by language of the conversation (a proxy for region):
 * US/UK/Canada lean on SMS & iMessage; Latin America, South Asia, the Arab world, Indonesia and East Africa
 * on WhatsApp; Chinese speakers on WeChat; parts of Eastern Europe / the Middle East on Viber and Telegram.
 */
export const POPULAR: Record<LangCode, string[]> = {
  en: ["sms", "whatsapp", "messenger", "email"],
  es: ["whatsapp", "telegram", "sms"],
  pt: ["whatsapp", "telegram", "sms"],
  fr: ["whatsapp", "sms", "messenger", "viber"],
  ar: ["whatsapp", "telegram", "viber"],
  hi: ["whatsapp", "sms", "telegram"],
  ur: ["whatsapp", "sms", "telegram"],
  id: ["whatsapp", "telegram", "line"],
  sw: ["whatsapp", "sms", "telegram"],
  zh: ["wechat", "line", "sms"],
};
