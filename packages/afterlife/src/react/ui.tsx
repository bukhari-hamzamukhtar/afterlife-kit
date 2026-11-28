import { AnimatePresence, motion, useReducedMotion, type PanInfo } from "motion/react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import type { Route } from "./router";
import { Mascot } from "./scare";
import { play } from "./sound";
import type { WispMood } from "./Wisp";

/* ------------------------------------------------------------------ */
/* Atmosphere: drifting fog + film grain                               */
/* ------------------------------------------------------------------ */
export function Atmosphere() {
  return (
    <>
      <div className="al-fog" aria-hidden />
      <div className="al-grain" aria-hidden />
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Page transitions: content slides through a fog sweep                */
/* ------------------------------------------------------------------ */
export function PageTransition({ route, children }: { route: Route; children: ReactNode }) {
  const reduce = useReducedMotion() ?? false;
  const dir = route.direction || 1;
  return (
    <AnimatePresence mode="popLayout" initial={false} custom={dir}>
      <motion.main
        key={route.path}
        custom={dir}
        variants={{
          enter: (d: number) =>
            reduce ? { opacity: 0 } : { opacity: 0, x: 90 * d, filter: "blur(14px)", scale: 0.96, rotate: d * 0.6 },
          center: { opacity: 1, x: 0, filter: "blur(0px)", scale: 1 },
          exit: (d: number) =>
            reduce ? { opacity: 0 } : { opacity: 0, x: -70 * d, filter: "blur(16px)", scale: 0.95, rotate: -d * 0.6 },
        }}
        initial="enter"
        animate="center"
        exit="exit"
        transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
        style={{ position: "relative" }}
      >
        {children}
      </motion.main>
    </AnimatePresence>
  );
}

/* ------------------------------------------------------------------ */
/* Bottom sheet with drag-to-dismiss                                   */
/* ------------------------------------------------------------------ */
export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const id = useId();
  const wide = typeof matchMedia !== "undefined" && matchMedia("(min-width: 900px)").matches;
  useEffect(() => {
    if (open) play("creak");
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="scrim"
          className="al-scrim"
          onClick={onClose}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, pointerEvents: "none" }}
        />
      )}
      {open && (
          <motion.div
            key="sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby={id}
            className="al-sheet"
            initial={wide ? { y: "-44%", x: "-50%", opacity: 0, scale: 0.96 } : { y: "100%", x: "-50%" }}
            animate={wide ? { y: "-50%", x: "-50%", opacity: 1, scale: 1 } : { y: 0, x: "-50%" }}
            exit={wide ? { y: "-44%", x: "-50%", opacity: 0, scale: 0.96 } : { y: "100%", x: "-50%" }}
            transition={{ type: "spring", stiffness: 380, damping: 36 }}
            drag={wide ? false : "y"}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_: unknown, info: PanInfo) => {
              if (info.offset.y > 120 || info.velocity.y > 600) onClose();
            }}
          >
            <div className="al-sheet-handle" />
            <h3 id={id}>{title}</h3>
            {children}
          </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/* ------------------------------------------------------------------ */
/* Floating action button (portalled so page transitions never move it) */
/* ------------------------------------------------------------------ */
export function Fab({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return createPortal(
    <motion.button
      className="al-fab"
      onClick={() => {
        play("pop");
        onClick();
      }}
      whileTap={{ scale: 0.92 }}
      whileHover={{ y: -2 }}
      initial={{ scale: 0, rotate: -8 }}
      animate={{ scale: 1, rotate: 0 }}
      exit={{ scale: 0 }}
      transition={{ type: "spring", stiffness: 400, damping: 20, delay: 0.15 }}
    >
      {children}
    </motion.button>,
    document.body,
  );
}

/* ------------------------------------------------------------------ */
/* Segmented control with a sliding thumb                              */
/* ------------------------------------------------------------------ */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (v: T) => void;
  label: string;
}) {
  // A plain x-animation rather than a shared layoutId: layout animations inside an exiting
  // AnimatePresence child (a closing Sheet) can keep it mounted, leaving an invisible scrim.
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div className="al-seg" role="group" aria-label={label} style={{ position: "relative", isolation: "isolate" }}>
      <motion.span
        aria-hidden
        className="al-seg-thumb"
        style={{ inset: "5px auto 5px 5px", width: `calc((100% - 10px - ${(options.length - 1) * 6}px) / ${options.length})` }}
        initial={false}
        animate={{ x: `calc(${index * 100}% + ${index * 6}px)` }}
        transition={{ type: "spring", stiffness: 500, damping: 38 }}
      />
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => {
            play("tick");
            onChange(o.value);
          }}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Tab bar with gliding highlight                                      */
/* ------------------------------------------------------------------ */
export function TabBar({
  tabs,
  active,
  onSelect,
}: {
  tabs: { id: string; label: string; icon: ReactNode }[];
  active: string;
  onSelect: (id: string) => void;
}) {
  return (
    <nav className="al-tabbar" aria-label="Main">
      {tabs.map((t) => (
        <button
          key={t.id}
          className="al-tab"
          aria-current={t.id === active ? "page" : undefined}
          onClick={() => onSelect(t.id)}
        >
          {t.id === active && (
            <motion.span
              layoutId="al-tab-glow"
              className="al-tab-glow"
              transition={{ type: "spring", stiffness: 420, damping: 34 }}
            />
          )}
          <motion.span animate={{ y: t.id === active ? -1 : 0, scale: t.id === active ? 1.1 : 1 }}>
            {t.icon}
          </motion.span>
          {t.label}
        </button>
      ))}
    </nav>
  );
}

/* ------------------------------------------------------------------ */
/* Empty state                                                          */
/* ------------------------------------------------------------------ */
export function EmptyState({
  title,
  children,
  mood = "sleepy",
}: {
  title: string;
  children?: ReactNode;
  mood?: WispMood;
}) {
  return (
    <motion.div
      className="al-empty"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.1 }}
    >
      <Mascot mood={mood} size={96} />
      <strong>{title}</strong>
      <div>{children}</div>
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */
/* Stagger list                                                         */
/* ------------------------------------------------------------------ */
export function StaggerList({ children, cols = false }: { children: ReactNode[]; cols?: boolean }) {
  return (
    <motion.ul
      className={cols ? "al-list al-list--cols" : "al-list"}
      initial="hidden"
      animate="show"
      variants={{ show: { transition: { staggerChildren: 0.04 } } }}
    >
      <AnimatePresence initial={false}>
        {children.map((c, i) => (
          <motion.li
            key={(c as { key?: string } | null)?.key ?? i}
            layout
            variants={{ hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0 } }}
            exit={{ opacity: 0, x: -30, transition: { duration: 0.2 } }}
          >
            {c}
          </motion.li>
        ))}
      </AnimatePresence>
    </motion.ul>
  );
}

/* ------------------------------------------------------------------ */
/* Toasts                                                               */
/* ------------------------------------------------------------------ */
interface Toast {
  id: number;
  text: string;
  mood: WispMood;
}
const ToastCtx = createContext<(text: string, mood?: WispMood) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const show = useCallback((text: string, mood: WispMood = "happy") => {
    clearTimeout(timer.current);
    play(mood === "error" ? "moan" : mood === "idle" ? "pop" : "chime");
    setToast({ id: Date.now(), text, mood });
    timer.current = setTimeout(() => setToast(null), 2600);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            className="al-toast"
            role="status"
            initial={{ opacity: 0, y: -30, x: "-50%", scale: 0.9 }}
            animate={{ opacity: 1, y: 0, x: "-50%", scale: 1 }}
            exit={{ opacity: 0, y: -20, x: "-50%", scale: 0.95 }}
            transition={{ type: "spring", stiffness: 420, damping: 30 }}
          >
            <Mascot mood={toast.mood} size={30} followPointer={false} />
            {toast.text}
          </motion.div>
        )}
      </AnimatePresence>
    </ToastCtx.Provider>
  );
}

export const useToast = () => useContext(ToastCtx);

/* ------------------------------------------------------------------ */
/* Animated number                                                      */
/* ------------------------------------------------------------------ */
export function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (reduce) {
      setShown(value);
      return;
    }
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / 650);
      const e = 1 - Math.pow(1 - k, 4);
      setShown(a + (value - a) * e);
      if (k < 1) raf = requestAnimationFrame(step);
      else from.current = value;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, reduce]);
  return <>{format(Math.round(shown))}</>;
}

/* ------------------------------------------------------------------ */
/* Summoning: intro curtain — Wisp rises, the title glows, fog parts    */
/* ------------------------------------------------------------------ */
export function Summoning({ label, once = false }: { label: string; once?: boolean }) {
  const reduce = useReducedMotion() ?? false;
  const [show, setShow] = useState(() => {
    if (!once) return true;
    try {
      return sessionStorage.getItem("al-summoned") !== "1";
    } catch {
      return true;
    }
  });
  useEffect(() => {
    if (!once || !show) return;
    try {
      sessionStorage.setItem("al-summoned", "1");
    } catch {
      /* private mode */
    }
    const t = setTimeout(() => setShow(false), reduce ? 300 : 1500);
    return () => clearTimeout(t);
  }, [once, show, reduce]);

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          className="al-curtain"
          style={{ display: "grid", placeItems: "center", pointerEvents: "auto" }}
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, filter: "blur(12px)", transition: { duration: 0.6 } }}
        >
          <div style={{ display: "grid", justifyItems: "center", gap: 14 }}>
            <motion.div
              initial={reduce ? false : { y: 60, opacity: 0, scale: 0.6 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              transition={{ type: "spring", stiffness: 120, damping: 12 }}
            >
              <Mascot mood="happy" size={110} followPointer={false} />
            </motion.div>
            <motion.div
              style={{ fontFamily: "var(--font-display)", fontSize: 34, letterSpacing: 1 }}
              initial={reduce ? false : { opacity: 0, letterSpacing: "12px", filter: "blur(8px)" }}
              animate={{ opacity: 1, letterSpacing: "1px", filter: "blur(0px)" }}
              transition={{ delay: 0.25, duration: 0.8 }}
            >
              {label}
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
