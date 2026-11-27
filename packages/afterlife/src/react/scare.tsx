import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { createContext, useContext, useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Bat } from "./Bat";
import type { Route } from "./router";
import { Wisp, type WispProps } from "./Wisp";

/* ------------------------------------------------------------------ */
/* Mascot slot: apps swap the character every kit component uses       */
/* ------------------------------------------------------------------ */
const MascotCtx = createContext<ComponentType<WispProps>>(Wisp);
export const MascotProvider = ({ mascot, children }: { mascot: ComponentType<WispProps>; children: ReactNode }) => (
  <MascotCtx.Provider value={mascot}>{children}</MascotCtx.Provider>
);
export function Mascot(props: WispProps) {
  const C = useContext(MascotCtx);
  return <C {...props} />;
}

/* ------------------------------------------------------------------ */
/* Jump-scare tab transitions                                           */
/* ------------------------------------------------------------------ */
export type ScareCharacter = "ghost" | "bats";

/** A ghost rushes at the camera. */
function GhostRush({ seed }: { seed: number }) {
  const fromLeft = seed % 2 === 0;
  return (
    <>
      <motion.div
        className="al-scare-dim"
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 0.55, 0] }}
        transition={{ duration: 0.7, times: [0, 0.35, 1] }}
      />
      <motion.div
        style={{ position: "absolute", left: "50%", top: "46%", translate: "-50% -50%" }}
        initial={{ x: fromLeft ? "-60vw" : "60vw", y: "18vh", scale: 0.35, opacity: 0, rotate: fromLeft ? -20 : 20 }}
        animate={{
          x: [fromLeft ? "-60vw" : "60vw", "0vw", "0vw"],
          y: ["18vh", "0vh", "-4vh"],
          scale: [0.35, 1.1, 5.5],
          opacity: [0, 1, 0],
          rotate: [fromLeft ? -20 : 20, 0, 0],
          filter: ["blur(4px)", "blur(0px)", "blur(14px)"],
        }}
        transition={{ duration: 0.72, times: [0, 0.45, 1], ease: [0.3, 0, 0.2, 1] }}
      >
        <Wisp mood="happy" size={160} followPointer={false} />
      </motion.div>
    </>
  );
}

/** A swarm of bats bursts across the screen. */
function BatSwarm({ seed, count = 9 }: { seed: number; count?: number }) {
  const rnd = (i: number) => {
    const x = Math.sin(seed * 999 + i * 77.7) * 10000;
    return x - Math.floor(x);
  };
  const ltr = seed % 2 === 0;
  return (
    <>
      <motion.div
        className="al-scare-dim"
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 0.45, 0] }}
        transition={{ duration: 0.8, times: [0, 0.3, 1] }}
      />
      {Array.from({ length: count }, (_, i) => {
        const y0 = 15 + rnd(i) * 70;
        const y1 = y0 + (rnd(i + 20) - 0.5) * 40;
        const size = 46 + rnd(i + 40) * 70;
        return (
          <motion.div
            key={i}
            style={{ position: "absolute", top: 0, left: 0 }}
            initial={{ x: ltr ? "-20vw" : "110vw", y: `${y0}vh`, scale: 0.6 }}
            animate={{
              x: ltr ? ["-20vw", "45vw", "115vw"] : ["110vw", "45vw", "-25vw"],
              y: [`${y0}vh`, `${(y0 + y1) / 2 - 8}vh`, `${y1}vh`],
              scale: [0.6, 1.15, 0.8],
            }}
            transition={{ duration: 0.75 + rnd(i + 60) * 0.25, delay: rnd(i + 80) * 0.18, ease: "easeIn" }}
          >
            <div style={{ scale: ltr ? "1 1" : "-1 1" }}>
              <Bat mood="syncing" size={size} />
            </div>
          </motion.div>
        );
      })}
    </>
  );
}

/**
 * Plays a short jump-scare whenever the top-level tab changes (not when drilling into a detail page).
 * Non-blocking, never steals focus, and disabled for prefers-reduced-motion.
 */
export function ScareTransitions({ route, character }: { route: Route; character: ScareCharacter }) {
  const reduce = useReducedMotion() ?? false;
  const tab = route.segments[0] ?? "";
  const prev = useRef(tab);
  const depth = useRef(route.segments.length);
  const [play, setPlay] = useState<number | null>(null);

  useEffect(() => {
    const sibling = route.segments.length <= 1 && depth.current <= 1;
    if (tab !== prev.current && sibling && !reduce) {
      setPlay(Date.now());
      const t = setTimeout(() => setPlay(null), 1100);
      prev.current = tab;
      depth.current = route.segments.length;
      return () => clearTimeout(t);
    }
    prev.current = tab;
    depth.current = route.segments.length;
  }, [tab, route.segments.length, reduce]);

  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {play !== null && (
        <motion.div key={play} className="al-scare" aria-hidden initial={{ opacity: 1 }} exit={{ opacity: 0 }}>
          {character === "bats" ? <BatSwarm seed={play} /> : <GhostRush seed={play} />}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/* ------------------------------------------------------------------ */
/* Alarm: a scare with a purpose                                        */
/* ------------------------------------------------------------------ */
export function ScareAlarm({
  open,
  title,
  children,
  action,
  onDismiss,
  character = "bats",
  tone = "danger",
}: {
  open: boolean;
  title: string;
  children?: ReactNode;
  action: string;
  onDismiss: () => void;
  character?: ScareCharacter;
  tone?: "danger" | "calm";
}) {
  const reduce = useReducedMotion() ?? false;
  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="alarm"
          className={`al-alarm al-alarm--${tone}`}
          role="alertdialog"
          aria-modal="true"
          aria-label={title}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.25 } }}
        >
          {!reduce && (
            <motion.div
              className="al-alarm-flash"
              initial={{ opacity: 0.9 }}
              animate={{ opacity: [0.9, 0.15, 0.6, 0.2] }}
              transition={{ duration: 1.1, times: [0, 0.3, 0.55, 1] }}
            />
          )}
          {!reduce && (character === "bats" ? <BatSwarm seed={7} count={14} /> : <GhostRush seed={3} />)}
          <motion.div
            className="al-alarm-card"
            initial={reduce ? { opacity: 0 } : { scale: 1.6, opacity: 0, rotate: -4 }}
            animate={reduce ? { opacity: 1 } : { scale: [1.6, 0.94, 1], opacity: 1, rotate: [-4, 2, 0], x: [0, -10, 9, -6, 4, 0] }}
            transition={{ duration: 0.7, delay: reduce ? 0 : 0.35 }}
          >
            <Mascot mood="error" size={84} followPointer={false} />
            <h2>{title}</h2>
            <div className="al-alarm-body">{children}</div>
            <button className="al-btn al-btn--primary al-btn--block" onClick={onDismiss} autoFocus>
              {action}
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
