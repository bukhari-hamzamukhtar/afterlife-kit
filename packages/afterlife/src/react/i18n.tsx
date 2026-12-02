import { motion } from "motion/react";
import { useState, useSyncExternalStore } from "react";
import { play } from "./sound";
import { Sheet } from "./ui";

/** Languages the kit knows how to present (apps supply the strings). */
export const LANGUAGES = [
  { code: "en", name: "English", rtl: false },
  { code: "es", name: "Español", rtl: false },
  { code: "pt", name: "Português", rtl: false },
  { code: "fr", name: "Français", rtl: false },
  { code: "ar", name: "العربية", rtl: true },
  { code: "hi", name: "हिन्दी", rtl: false },
  { code: "ur", name: "اردو", rtl: true },
  { code: "id", name: "Bahasa Indonesia", rtl: false },
  { code: "sw", name: "Kiswahili", rtl: false },
  { code: "zh", name: "中文", rtl: false },
] as const;
export type LangCode = (typeof LANGUAGES)[number]["code"];

const KEY = "afterlife:lang";
const subs = new Set<() => void>();
const guess = (): LangCode => {
  try {
    const saved = localStorage.getItem(KEY) as LangCode | null;
    if (saved && LANGUAGES.some((l) => l.code === saved)) return saved;
  } catch {
    /* ignore */
  }
  const nav = (typeof navigator !== "undefined" ? navigator.language : "en").slice(0, 2) as LangCode;
  return LANGUAGES.some((l) => l.code === nav) ? nav : "en";
};
let lang: LangCode = typeof window === "undefined" ? "en" : guess();

function apply() {
  if (typeof document === "undefined") return;
  const meta = LANGUAGES.find((l) => l.code === lang)!;
  document.documentElement.lang = lang;
  document.documentElement.dir = meta.rtl ? "rtl" : "ltr";
}
apply();

export function setLang(code: LangCode) {
  lang = code;
  try {
    localStorage.setItem(KEY, code);
  } catch {
    /* ignore */
  }
  apply();
  subs.forEach((f) => f());
}

export function useLang(): LangCode {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => lang,
    () => "en" as LangCode,
  );
}

/** Build a typed translator from per-language string tables (English is the fallback). */
export function createI18n<K extends string>(tables: { en: Record<K, string> } & Partial<Record<LangCode, Partial<Record<K, string>>>>) {
  return function useT() {
    const l = useLang();
    return (key: K, vars?: Record<string, string | number>) => {
      let s: string = (tables[l] as Partial<Record<K, string>> | undefined)?.[key] ?? tables.en[key];
      if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
      return s;
    };
  };
}

/** Globe button + sheet listing every language, each written in itself. */
export function LanguagePicker({ title = "Language" }: { title?: string }) {
  const current = useLang();
  const [open, setOpen] = useState(false);
  return (
    <>
      <motion.button className="al-iconbtn" data-tour="language" aria-label={`${title}: ${LANGUAGES.find((l) => l.code === current)?.name}`} whileTap={{ scale: 0.88, rotate: 30 }} onClick={() => setOpen(true)}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18" />
        </svg>
      </motion.button>
      <Sheet open={open} onClose={() => setOpen(false)} title={title}>
        <div className="al-lang-grid">
          {LANGUAGES.map((l, i) => (
            <motion.button
              key={l.code}
              className="al-btn"
              aria-pressed={l.code === current}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.03 }}
              onClick={() => {
                play("chime");
                setLang(l.code);
                setOpen(false);
              }}
              style={{ justifyContent: "flex-start", direction: l.rtl ? "rtl" : "ltr" }}
            >
              {l.name}
            </motion.button>
          ))}
        </div>
      </Sheet>
    </>
  );
}
