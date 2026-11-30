import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { createContext, useContext, useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Bat } from "./Bat";
import type { Route } from "./router";
import { play, type SfxName } from "./sound";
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
/* The cast of transition scares                                         */
/* ------------------------------------------------------------------ */
export type ScareCharacter = "ghost" | "bats" | "spiders" | "lightning" | "pumpkin" | "fog" | "eyes";
export const SCARE_MS = 1400;
const SOUND: Record<ScareCharacter, SfxName[]> = {
  ghost: ["swoop", "moan"],
  bats: ["swoop", "squeak"],
  spiders: ["skitter", "whoosh"],
  lightning: ["thunder"],
  pumpkin: ["whoosh", "cackle"],
  fog: ["swoop"],
  eyes: ["heartbeat", "organ"],
};

const rnd = (seed: number, i: number) => {
  const x = Math.sin(seed * 999 + i * 77.7) * 10000;
  return x - Math.floor(x);
};

function Dim({ peak = 0.55, dur = 1.1 }: { peak?: number; dur?: number }) {
  return (
    <motion.div className="al-scare-dim" initial={{ opacity: 0 }} animate={{ opacity: [0, peak, 0] }} transition={{ duration: dur, times: [0, 0.35, 1] }} />
  );
}

function GhostRush({ seed }: { seed: number }) {
  const fromLeft = seed % 2 === 0;
  return (
    <>
      <Dim />
      <motion.div
        style={{ position: "absolute", left: "50%", top: "46%", translate: "-50% -50%" }}
        initial={{ x: fromLeft ? "-60vw" : "60vw", y: "18vh", scale: 0.35, opacity: 0 }}
        animate={{
          x: [fromLeft ? "-60vw" : "60vw", "0vw", "0vw", "0vw"],
          y: ["18vh", "0vh", "0vh", "-4vh"],
          scale: [0.35, 1.1, 1.25, 6],
          opacity: [0, 1, 1, 0],
          filter: ["blur(4px)", "blur(0px)", "blur(0px)", "blur(16px)"],
        }}
        transition={{ duration: 1.2, times: [0, 0.4, 0.62, 1], ease: [0.3, 0, 0.2, 1] }}
      >
        <Wisp mood="happy" size={170} followPointer={false} />
      </motion.div>
    </>
  );
}

export function BatSwarm({ seed, count = 10 }: { seed: number; count?: number }) {
  const ltr = seed % 2 === 0;
  return (
    <>
      <Dim peak={0.45} />
      {Array.from({ length: count }, (_, i) => {
        const y0 = 15 + rnd(seed, i) * 70;
        const y1 = y0 + (rnd(seed, i + 20) - 0.5) * 40;
        const size = 46 + rnd(seed, i + 40) * 80;
        return (
          <motion.div
            key={i}
            style={{ position: "absolute", top: 0, left: 0 }}
            initial={{ x: ltr ? "-20vw" : "110vw", y: `${y0}vh`, scale: 0.6 }}
            animate={{ x: ltr ? ["-20vw", "45vw", "115vw"] : ["110vw", "45vw", "-25vw"], y: [`${y0}vh`, `${(y0 + y1) / 2 - 8}vh`, `${y1}vh`], scale: [0.6, 1.2, 0.8] }}
            transition={{ duration: 0.95 + rnd(seed, i + 60) * 0.3, delay: rnd(seed, i + 80) * 0.25, ease: "easeIn" }}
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

function SpiderDrop({ seed }: { seed: number }) {
  return (
    <>
      <Dim peak={0.4} />
      {Array.from({ length: 6 }, (_, i) => {
        const x = 8 + i * 16 + rnd(seed, i) * 6;
        const drop = 30 + rnd(seed, i + 9) * 45;
        return (
          <motion.div
            key={i}
            style={{ position: "absolute", left: `${x}vw`, top: 0, width: 2, originY: 0, background: "rgba(255,255,255,.5)" }}
            initial={{ height: 0 }}
            animate={{ height: [`0vh`, `${drop}vh`, `${drop - 4}vh`, `${drop}vh`, "0vh"] }}
            transition={{ duration: 1.3, times: [0, 0.35, 0.5, 0.65, 1], delay: i * 0.05, ease: "easeInOut" }}
          >
            <svg viewBox="0 0 60 60" width="56" height="56" style={{ position: "absolute", bottom: -40, left: -27 }}>
              {[-1, 1].map((s) => [0, 1, 2, 3].map((j) => <path key={`${s}${j}`} d={`M30 32 Q${30 + s * (14 + j * 3)} ${18 + j * 8} ${30 + s * (24 + j * 2)} ${28 + j * 9}`} stroke="#120e1c" strokeWidth="3" fill="none" />))}
              <ellipse cx="30" cy="34" rx="12" ry="14" fill="#120e1c" />
              <circle cx="30" cy="19" r="9" fill="#120e1c" />
              <circle cx="26.5" cy="18" r="2.6" fill="#ff4d5e" />
              <circle cx="33.5" cy="18" r="2.6" fill="#ff4d5e" />
            </svg>
          </motion.div>
        );
      })}
    </>
  );
}

function Lightning({ seed }: { seed: number }) {
  const x = 30 + rnd(seed, 1) * 40;
  return (
    <>
      <motion.div style={{ position: "absolute", inset: 0, background: "#e9f2ff" }} initial={{ opacity: 0 }} animate={{ opacity: [0, 0.85, 0, 0.6, 0] }} transition={{ duration: 0.7, times: [0, 0.08, 0.25, 0.35, 1] }} />
      <motion.svg viewBox="0 0 100 300" preserveAspectRatio="none" style={{ position: "absolute", left: `${x}vw`, top: 0, width: "16vw", height: "70vh" }} initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 0, 1, 0] }} transition={{ duration: 0.8, times: [0, 0.08, 0.25, 0.35, 1] }}>
        <path d="M60 0 L35 120 L58 120 L28 300 L80 100 L55 100 L80 0 Z" fill="#fffbe0" style={{ filter: "drop-shadow(0 0 12px #bfe0ff)" }} />
      </motion.svg>
      <Dim peak={0.5} dur={1.3} />
    </>
  );
}

function PumpkinRoll({ seed }: { seed: number }) {
  const ltr = seed % 2 === 1;
  return (
    <>
      <Dim peak={0.35} />
      <motion.div
        style={{ position: "absolute", bottom: "12vh", left: 0 }}
        initial={{ x: ltr ? "-30vw" : "110vw", rotate: 0 }}
        animate={{ x: ltr ? ["-30vw", "40vw", "40vw", "120vw"] : ["110vw", "40vw", "40vw", "-40vw"], rotate: ltr ? [0, 360, 360, 900] : [0, -360, -360, -900], y: [0, 0, -60, 0] }}
        transition={{ duration: 1.3, times: [0, 0.4, 0.55, 1], ease: "easeInOut" }}
      >
        <svg viewBox="0 0 88 80" width="200" height="180">
          <ellipse cx="25" cy="45" rx="20" ry="30" fill="#e8741c" />
          <ellipse cx="63" cy="45" rx="20" ry="30" fill="#e8741c" />
          <ellipse cx="44" cy="45" rx="22" ry="32" fill="#f58a2a" />
          <path d="M22 34 l7 -9 l7 9 z M48 34 l7 -9 l7 9 z" fill="#ffe27a" />
          <path d="M24 48 q20 16 40 0 l-6 4 l-4 -4 l-4 5 l-5 -5 l-5 5 l-4 -5 l-4 4 z" fill="#ffe27a" />
          <path d="M44 10 q4 -8 10 -6" stroke="#3f6b2a" strokeWidth="5" fill="none" />
        </svg>
      </motion.div>
    </>
  );
}

function FogWall({ seed }: { seed: number }) {
  const ltr = seed % 2 === 0;
  return (
    <motion.div
      style={{ position: "absolute", top: 0, bottom: 0, width: "160vw", background: "linear-gradient(90deg, transparent, rgba(200,190,255,.55) 25%, rgba(220,215,255,.75) 50%, rgba(200,190,255,.55) 75%, transparent)", filter: "blur(30px)" }}
      initial={{ x: ltr ? "-160vw" : "100vw" }}
      animate={{ x: ltr ? ["-160vw", "100vw"] : ["100vw", "-160vw"] }}
      transition={{ duration: 1.3, ease: "easeInOut" }}
    />
  );
}

function Eyes({ seed }: { seed: number }) {
  return (
    <>
      <motion.div style={{ position: "absolute", inset: 0, background: "#000" }} initial={{ opacity: 0 }} animate={{ opacity: [0, 0.92, 0.92, 0] }} transition={{ duration: 1.3, times: [0, 0.2, 0.75, 1] }} />
      {Array.from({ length: 9 }, (_, i) => (
        <motion.svg
          key={i}
          viewBox="0 0 60 26"
          width={50 + rnd(seed, i) * 50}
          style={{ position: "absolute", left: `${8 + rnd(seed, i + 5) * 80}vw`, top: `${10 + rnd(seed, i + 7) * 75}vh` }}
          initial={{ scaleY: 0, opacity: 0 }}
          animate={{ scaleY: [0, 1, 1, 0.1, 1, 0], opacity: [0, 1, 1, 1, 1, 0] }}
          transition={{ duration: 1.25, delay: 0.1 + rnd(seed, i + 3) * 0.3, times: [0, 0.2, 0.5, 0.55, 0.6, 1] }}
        >
          <ellipse cx="15" cy="13" rx="11" ry="9" fill={i % 3 ? "#ffe06a" : "#ff4d5e"} />
          <ellipse cx="45" cy="13" rx="11" ry="9" fill={i % 3 ? "#ffe06a" : "#ff4d5e"} />
          <ellipse cx="15" cy="13" rx="3" ry="7" fill="#000" />
          <ellipse cx="45" cy="13" rx="3" ry="7" fill="#000" />
        </motion.svg>
      ))}
    </>
  );
}

function Scare({ who, seed }: { who: ScareCharacter; seed: number }) {
  switch (who) {
    case "bats":
      return <BatSwarm seed={seed} />;
    case "spiders":
      return <SpiderDrop seed={seed} />;
    case "lightning":
      return <Lightning seed={seed} />;
    case "pumpkin":
      return <PumpkinRoll seed={seed} />;
    case "fog":
      return <FogWall seed={seed} />;
    case "eyes":
      return <Eyes seed={seed} />;
    default:
      return <GhostRush seed={seed} />;
  }
}

/** Play one scare on demand (loading, saving, alarms…). Returns a trigger function. */
const bus = new Set<(c: ScareCharacter) => void>();
export function triggerScare(c: ScareCharacter) {
  bus.forEach((fn) => fn(c));
}

/**
 * Plays a jump-scare whenever the top-level tab changes, rotating through the app's cast.
 * Non-blocking (pointer-events: none), and disabled for prefers-reduced-motion.
 */
export function ScareTransitions({ route, character }: { route: Route; character: ScareCharacter | ScareCharacter[] }) {
  const reduce = useReducedMotion() ?? false;
  const cast = Array.isArray(character) ? character : [character];
  const tab = route.segments[0] ?? "";
  const prev = useRef(tab);
  const depth = useRef(route.segments.length);
  const turn = useRef(0);
  const [play_, setPlay] = useState<{ id: number; who: ScareCharacter } | null>(null);

  const fire = (who: ScareCharacter) => {
    if (reduce) return;
    SOUND[who].forEach((s, i) => setTimeout(() => play(s), i * 180));
    setPlay({ id: Date.now(), who });
  };

  useEffect(() => {
    const on = (c: ScareCharacter) => fire(c);
    bus.add(on);
    return () => {
      bus.delete(on);
    };
  });

  useEffect(() => {
    const sibling = route.segments.length <= 1 && depth.current <= 1;
    if (tab !== prev.current) {
      if (sibling) {
        fire(cast[turn.current++ % cast.length]!);
      } else {
        play("whoosh");
      }
    }
    prev.current = tab;
    depth.current = route.segments.length;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, route.segments.length]);

  useEffect(() => {
    if (!play_) return;
    const t = setTimeout(() => setPlay(null), SCARE_MS + 100);
    return () => clearTimeout(t);
  }, [play_]);

  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {play_ && (
        <motion.div key={play_.id} className="al-scare" aria-hidden initial={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <Scare who={play_.who} seed={play_.id % 97} />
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
  secondary,
}: {
  open: boolean;
  title: string;
  children?: ReactNode;
  action: string;
  onDismiss: () => void;
  character?: ScareCharacter;
  tone?: "danger" | "calm";
  /** Optional second action, e.g. "Show on the map". Dismisses the alarm too. */
  secondary?: { label: string; onClick: () => void };
}) {
  const reduce = useReducedMotion() ?? false;
  useEffect(() => {
    if (!open) return;
    play("organ");
    setTimeout(() => play("squeak"), 200);
    const hb = setInterval(() => play("heartbeat"), 1100);
    return () => clearInterval(hb);
  }, [open]);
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
          {!reduce && <Scare who={character} seed={7} />}
          <motion.div
            className="al-alarm-card"
            initial={reduce ? { opacity: 0 } : { scale: 1.6, opacity: 0, rotate: -4 }}
            animate={reduce ? { opacity: 1 } : { scale: [1.6, 0.94, 1], opacity: 1, rotate: [-4, 2, 0], x: [0, -10, 9, -6, 4, 0] }}
            transition={{ duration: 0.7, delay: reduce ? 0 : 0.35 }}
          >
            <Mascot mood="error" size={84} followPointer={false} />
            <h2>{title}</h2>
            <div className="al-alarm-body">{children}</div>
            <button
              className="al-btn al-btn--primary al-btn--block"
              onClick={() => {
                play("chime");
                onDismiss();
              }}
              autoFocus
            >
              {action}
            </button>
            {secondary && (
              <button
                className="al-btn al-btn--block"
                style={{ marginTop: 8 }}
                onClick={() => {
                  play("whoosh");
                  secondary.onClick();
                  onDismiss();
                }}
              >
                {secondary.label}
              </button>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
