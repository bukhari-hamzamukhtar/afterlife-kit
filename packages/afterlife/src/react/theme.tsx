import { AnimatePresence, motion } from "motion/react";
import { useSyncExternalStore } from "react";

export type ThemeMode = "system" | "light" | "dark";
const KEY = "afterlife:theme";
const subs = new Set<() => void>();

const media = () => (typeof matchMedia === "undefined" ? null : matchMedia("(prefers-color-scheme: light)"));

function readMode(): ThemeMode {
  try {
    const m = localStorage.getItem(KEY);
    return m === "light" || m === "dark" ? m : "system";
  } catch {
    return "system";
  }
}

let mode: ThemeMode = typeof window === "undefined" ? "system" : readMode();
const resolved = (): "light" | "dark" => (mode === "system" ? (media()?.matches ? "light" : "dark") : mode);

function apply() {
  if (typeof document === "undefined") return;
  const r = resolved();
  document.documentElement.dataset.theme = r;
  const meta = document.querySelector('meta[name="theme-color"]');
  const bg = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
  if (meta && bg) meta.setAttribute("content", bg);
  subs.forEach((fn) => fn());
}

// Apply before the first React render, so there is no flash of the wrong theme.
if (typeof window !== "undefined") {
  apply();
  media()?.addEventListener("change", () => mode === "system" && apply());
}

export function setThemeMode(next: ThemeMode) {
  mode = next;
  try {
    if (next === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, next);
  } catch {
    /* ignore */
  }
  apply();
}

/** Current theme ("light" | "dark", after resolving "system"). */
export function useTheme(): { theme: "light" | "dark"; mode: ThemeMode; setMode: (m: ThemeMode) => void } {
  const theme = useSyncExternalStore(
    (fn) => {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    resolved,
    () => "dark" as const,
  );
  return { theme, mode, setMode: setThemeMode };
}

/** Sun/moon toggle. The moon is the sun with a bite taken out of it. */
export function ThemeToggle() {
  const { theme, setMode } = useTheme();
  const dark = theme === "dark";
  return (
    <motion.button
      className="al-iconbtn al-theme-toggle"
      onClick={() => setMode(dark ? "light" : "dark")}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      whileTap={{ scale: 0.88, rotate: -20 }}
    >
      <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden>
        <mask id="al-moon-mask">
          <rect x="0" y="0" width="24" height="24" fill="#fff" />
          <motion.circle
            r="7"
            fill="#000"
            initial={false}
            animate={dark ? { cx: 16, cy: 8 } : { cx: 30, cy: -6 }}
            transition={{ type: "spring", stiffness: 260, damping: 22 }}
          />
        </mask>
        <motion.circle
          cx="12"
          cy="12"
          fill="currentColor"
          mask="url(#al-moon-mask)"
          initial={false}
          animate={{ r: dark ? 8 : 5 }}
          transition={{ type: "spring", stiffness: 260, damping: 20 }}
        />
        <AnimatePresence initial={false}>
          {!dark && (
            <motion.g
              key="rays"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              initial={{ opacity: 0, rotate: -45, scale: 0.6 }}
              animate={{ opacity: 1, rotate: 0, scale: 1 }}
              exit={{ opacity: 0, rotate: 45, scale: 0.6 }}
              style={{ originX: "12px", originY: "12px" }}
            >
              {Array.from({ length: 8 }, (_, i) => {
                const a = (i * Math.PI) / 4;
                return (
                  <line
                    key={i}
                    x1={12 + Math.cos(a) * 8}
                    y1={12 + Math.sin(a) * 8}
                    x2={12 + Math.cos(a) * 10.5}
                    y2={12 + Math.sin(a) * 10.5}
                  />
                );
              })}
            </motion.g>
          )}
        </AnimatePresence>
      </svg>
    </motion.button>
  );
}
