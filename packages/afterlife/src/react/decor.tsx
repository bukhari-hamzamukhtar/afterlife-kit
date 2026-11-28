import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, useSpring, useTransform, type MotionStyle } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { play } from "./sound";

/* Every piece of decor is interactive, springy and makes a sound. None of them ever blocks the app:
   the layer is pointer-events:none and only the creatures themselves catch taps. */

/* ------------------------------------------------------------------ */
/* Spider on a thread — pull it down, let go, it bounces back           */
/* ------------------------------------------------------------------ */
export function Spider({ x, rest = 90, size = 44 }: { x: string; rest?: number; size?: number }) {
  const reduce = useReducedMotion();
  const y = useMotionValue(rest);
  const spring = useSpring(y, { stiffness: 120, damping: 7 });
  const thread = useTransform(spring, (v) => Math.max(0, v));
  const [wiggle, setWiggle] = useState(0);
  useEffect(() => {
    if (reduce) return;
    const t = setInterval(() => y.set(rest + (Math.random() - 0.3) * 60), 3200 + Math.random() * 2000);
    return () => clearInterval(t);
  }, [rest, y, reduce]);
  return (
    <div className="al-decor-item" style={{ position: "absolute", left: x, top: 0, width: size, pointerEvents: "none" }}>
      <motion.div style={{ position: "absolute", left: size / 2 - 0.75, top: 0, width: 1.5, height: thread, background: "var(--decor-thread, rgba(255,255,255,.35))" }} />
      <motion.button
        aria-label="Poke the spider"
        className="al-decor-hit"
        style={{ position: "absolute", left: 0, top: spring, width: size, height: size }}
        drag="y"
        dragConstraints={{ top: 20, bottom: 340 }}
        dragElastic={0.15}
        onDrag={(_, i) => y.set(Math.max(20, Math.min(340, rest + i.offset.y)))}
        onDragEnd={() => {
          y.set(rest);
          play("skitter");
        }}
        onTap={() => {
          setWiggle((w) => w + 1);
          play("skitter");
          y.set(rest - 40);
          setTimeout(() => y.set(rest), 350);
        }}
      >
        <motion.svg viewBox="0 0 60 60" width={size} height={size} key={wiggle} animate={{ rotate: [0, -18, 14, -8, 0] }} transition={{ duration: 0.5 }}>
          {[-1, 1].map((s) =>
            [0, 1, 2, 3].map((i) => (
              <motion.path
                key={`${s}${i}`}
                d={`M30 32 Q${30 + s * (14 + i * 3)} ${18 + i * 8} ${30 + s * (24 + i * 2)} ${28 + i * 9}`}
                stroke="var(--decor-spider, #1a1424)"
                strokeWidth="2.4"
                fill="none"
                strokeLinecap="round"
                animate={reduce ? undefined : { rotate: [0, s * 6, 0] }}
                transition={{ duration: 0.6 + i * 0.1, repeat: Infinity }}
                style={{ originX: "30px", originY: "32px" }}
              />
            )),
          )}
          <ellipse cx="30" cy="34" rx="11" ry="13" fill="var(--decor-spider, #1a1424)" />
          <circle cx="30" cy="20" r="8" fill="var(--decor-spider, #1a1424)" />
          <circle cx="27" cy="19" r="2.2" fill="#ff4d5e" />
          <circle cx="33" cy="19" r="2.2" fill="#ff4d5e" />
        </motion.svg>
      </motion.button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Cobweb in a corner — touch it and it shivers                         */
/* ------------------------------------------------------------------ */
export function Cobweb({ corner = "tl", size = 150 }: { corner?: "tl" | "tr" | "bl" | "br"; size?: number }) {
  const [k, setK] = useState(0);
  const flip = { tl: "1 1", tr: "-1 1", bl: "1 -1", br: "-1 -1" }[corner];
  const pos: MotionStyle = { tl: { left: 0, top: 0 }, tr: { right: 0, top: 0 }, bl: { left: 0, bottom: 0 }, br: { right: 0, bottom: 0 } }[corner];
  const shake = () => {
    setK((v) => v + 1);
    play("tick");
  };
  const rays = 6;
  return (
    <motion.svg
      className="al-decor-hit"
      role="img"
      aria-label="Cobweb"
      viewBox="0 0 150 150"
      width={size}
      height={size}
      style={{ position: "absolute", ...pos, scale: flip, originX: 0, originY: 0 }}
      onPointerEnter={shake}
      onTap={shake}
    >
      <motion.g key={k} animate={{ rotate: [0, 3, -2, 1, 0], skewX: [0, 4, -3, 1, 0] }} transition={{ duration: 0.9 }} style={{ originX: "0px", originY: "0px" }}>
        {Array.from({ length: rays }, (_, i) => {
          const a = (i / (rays - 1)) * (Math.PI / 2);
          return <line key={i} x1="0" y1="0" x2={Math.cos(a) * 150} y2={Math.sin(a) * 150} stroke="var(--decor-web, rgba(255,255,255,.3))" strokeWidth="1" />;
        })}
        {[30, 55, 82, 110, 138].map((r) => {
          let d = "";
          for (let i = 0; i < rays; i++) {
            const a = (i / (rays - 1)) * (Math.PI / 2);
            const x = Math.cos(a) * r;
            const y = Math.sin(a) * r;
            if (i === 0) d += `M${x} ${y}`;
            else {
              const am = ((i - 0.5) / (rays - 1)) * (Math.PI / 2);
              d += ` Q${Math.cos(am) * r * 0.82} ${Math.sin(am) * r * 0.82} ${x} ${y}`;
            }
          }
          return <path key={r} d={d} stroke="var(--decor-web, rgba(255,255,255,.3))" strokeWidth="1" fill="none" />;
        })}
      </motion.g>
    </motion.svg>
  );
}

/* ------------------------------------------------------------------ */
/* Jack-o'-lantern — tap for a new face, drag to toss                   */
/* ------------------------------------------------------------------ */
const FACES = [
  { eyes: "M22 34 l7 -9 l7 9 z M48 34 l7 -9 l7 9 z", mouth: "M24 48 q20 16 40 0 l-6 4 l-4 -4 l-4 5 l-5 -5 l-5 5 l-4 -5 l-4 4 z" },
  { eyes: "M22 30 a6 6 0 1 0 12 0 a6 6 0 1 0 -12 0 M52 30 a6 6 0 1 0 12 0 a6 6 0 1 0 -12 0", mouth: "M34 50 a9 11 0 1 0 18 0 a9 11 0 1 0 -18 0" },
  { eyes: "M22 32 l12 -4 l-2 6 z M66 32 l-12 -4 l2 6 z", mouth: "M22 50 l8 6 l6 -6 l8 6 l8 -6 l8 6 l8 -6" },
];
export function Pumpkin({ size = 84, style }: { size?: number; style?: MotionStyle }) {
  const [face, setFace] = useState(0);
  const [flare, setFlare] = useState(0);
  const f = FACES[face % FACES.length]!;
  return (
    <motion.button
      aria-label="Jack-o'-lantern"
      className="al-decor-hit"
      style={{ position: "absolute", width: size, height: size, ...style }}
      drag
      dragSnapToOrigin
      dragElastic={0.5}
      whileDrag={{ scale: 1.15, rotate: 12 }}
      onDragEnd={() => play("pop")}
      onTap={() => {
        setFace((v) => v + 1);
        setFlare((v) => v + 1);
        play("cackle");
      }}
      whileTap={{ scale: 0.9 }}
    >
      <motion.svg viewBox="0 0 88 80" width={size} height={size} key={flare} animate={{ rotate: [0, -10, 8, -4, 0] }} transition={{ duration: 0.6 }}>
        <path d="M44 10 q4 -8 10 -6" stroke="#3f6b2a" strokeWidth="5" fill="none" strokeLinecap="round" />
        <ellipse cx="25" cy="45" rx="20" ry="30" fill="#e8741c" />
        <ellipse cx="63" cy="45" rx="20" ry="30" fill="#e8741c" />
        <ellipse cx="44" cy="45" rx="22" ry="32" fill="#f58a2a" />
        <motion.g animate={{ opacity: [0.75, 1, 0.8, 1] }} transition={{ duration: 0.4, repeat: Infinity, repeatType: "mirror" }}>
          <path d={f.eyes} fill="#ffe27a" />
          <path d={f.mouth} fill="#ffe27a" stroke="#ffe27a" strokeLinejoin="round" />
        </motion.g>
      </motion.svg>
      <motion.span
        key={`g${flare}`}
        style={{ position: "absolute", inset: -size * 0.4, borderRadius: "50%", background: "radial-gradient(circle, rgba(255,180,60,.45), transparent 65%)", pointerEvents: "none" }}
        initial={{ opacity: 0.9, scale: 0.6 }}
        animate={{ opacity: 0.25, scale: 1 }}
        transition={{ duration: 0.8 }}
      />
    </motion.button>
  );
}

/* ------------------------------------------------------------------ */
/* Candle — tap to blow it out; it relights itself                      */
/* ------------------------------------------------------------------ */
export function Candle({ height = 70, style }: { height?: number; style?: MotionStyle }) {
  const [lit, setLit] = useState(true);
  return (
    <motion.button
      aria-label={lit ? "Blow out the candle" : "Candle"}
      className="al-decor-hit"
      style={{ position: "absolute", width: 34, height: height + 40, ...style }}
      onClick={() => {
        if (!lit) return;
        setLit(false);
        play("blow");
        setTimeout(() => {
          setLit(true);
          play("pop");
        }, 2600);
      }}
    >
      <svg viewBox="0 0 34 110" width="34" height={height + 40} style={{ overflow: "visible" }}>
        <rect x="8" y="40" width="18" height="70" rx="3" fill="#efe6d2" />
        <path d="M8 46 q3 10 0 18 M26 52 q-3 12 0 22" stroke="#d9cdb2" strokeWidth="3" fill="none" />
        <line x1="17" y1="40" x2="17" y2="33" stroke="#222" strokeWidth="2" />
        <AnimatePresence>
          {lit ? (
            <motion.g key="flame" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0, opacity: 0 }} style={{ originX: "17px", originY: "34px" }}>
              <circle cx="17" cy="24" r="16" fill="rgba(255,200,80,.18)" />
              <motion.path
                d="M17 6 C24 16 24 26 17 34 C10 26 10 16 17 6 Z"
                fill="#ffcf4a"
                animate={{ scaleX: [1, 0.85, 1.08, 0.95, 1], scaleY: [1, 1.08, 0.94, 1.04, 1], skewX: [0, 4, -3, 2, 0] }}
                transition={{ duration: 0.9, repeat: Infinity }}
                style={{ originX: "17px", originY: "34px" }}
              />
              <path d="M17 18 C20 23 20 28 17 32 C14 28 14 23 17 18 Z" fill="#ff8a2a" />
            </motion.g>
          ) : (
            <motion.path
              key="smoke"
              d="M17 32 q-6 -8 0 -14 q6 -6 0 -14"
              stroke="rgba(200,200,220,.6)"
              strokeWidth="3"
              fill="none"
              initial={{ opacity: 0.9, y: 0 }}
              animate={{ opacity: 0, y: -26 }}
              transition={{ duration: 1.6 }}
            />
          )}
        </AnimatePresence>
      </svg>
    </motion.button>
  );
}

/* ------------------------------------------------------------------ */
/* Drifting ghosts — they flee from your pointer; tap one to poof it    */
/* ------------------------------------------------------------------ */
function MiniGhost({ startX, startY, scale }: { startX: number; startY: number; scale: number }) {
  const ref = useRef<HTMLButtonElement>(null);
  const x = useSpring(0, { stiffness: 40, damping: 10 });
  const y = useSpring(0, { stiffness: 40, damping: 10 });
  const [poof, setPoof] = useState(false);
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const dx = r.left + r.width / 2 - e.clientX;
      const dy = r.top + r.height / 2 - e.clientY;
      const d = Math.hypot(dx, dy);
      if (d < 140) {
        x.set(x.get() + (dx / d) * 70);
        y.set(y.get() + (dy / d) * 70);
      }
    };
    const drift = setInterval(() => {
      x.set(x.get() * 0.7 + (Math.random() - 0.5) * 60);
      y.set(y.get() * 0.7 + (Math.random() - 0.5) * 40);
    }, 2400);
    window.addEventListener("pointermove", onMove);
    return () => {
      window.removeEventListener("pointermove", onMove);
      clearInterval(drift);
    };
  }, [x, y]);
  return (
    <motion.button
      ref={ref}
      aria-label="Ghost"
      className="al-decor-hit"
      style={{ position: "absolute", left: `${startX}%`, top: `${startY}%`, x, y, width: 46 * scale, height: 54 * scale }}
      onTap={() => {
        setPoof(true);
        play("moan");
        setTimeout(() => setPoof(false), 2200);
      }}
      animate={poof ? { scale: [1, 1.6, 0], opacity: [1, 0.6, 0] } : { scale: 1, opacity: 0.85, rotate: [0, 4, -4, 0] }}
      transition={poof ? { duration: 0.45 } : { rotate: { duration: 3, repeat: Infinity }, default: { duration: 0.6 } }}
    >
      <svg viewBox="0 0 46 54" width={46 * scale} height={54 * scale}>
        <path d="M4 26 C4 10 14 2 23 2 C32 2 42 10 42 26 L42 50 L36 45 L30 51 L23 45 L16 51 L10 45 L4 50 Z" fill="var(--decor-ghost, rgba(240,236,255,.85))" />
        <circle cx="16" cy="22" r="3.4" fill="#231a47" />
        <circle cx="30" cy="22" r="3.4" fill="#231a47" />
        <ellipse cx="23" cy="32" rx="3" ry="4" fill="#231a47" />
      </svg>
    </motion.button>
  );
}

/* ------------------------------------------------------------------ */
/* Tombstone — tap it and a hand waves out of the grave                 */
/* ------------------------------------------------------------------ */
export function Tombstone({ label = "RIP", style, size = 80 }: { label?: string; style?: MotionStyle; size?: number }) {
  const [hand, setHand] = useState(0);
  return (
    <motion.button
      aria-label="Tombstone"
      className="al-decor-hit"
      style={{ position: "absolute", width: size, height: size * 1.1, ...style }}
      onClick={() => {
        setHand((h) => h + 1);
        play("creak");
      }}
    >
      <svg viewBox="0 0 80 88" width={size} height={size * 1.1} style={{ overflow: "visible" }}>
        <AnimatePresence>
          {hand > 0 && (
            <motion.g
              key={hand}
              initial={{ y: 30, opacity: 0 }}
              animate={{ y: [30, -6, -6, 30], opacity: [0, 1, 1, 0], rotate: [0, -8, 8, -8, 0] }}
              transition={{ duration: 2.2, times: [0, 0.25, 0.75, 1] }}
            >
              <path d="M60 72 v-22 M56 52 v-12 M60 50 v-14 M64 52 v-12 M68 56 v-8 M54 58 l-6 -6" stroke="#e8e2d0" strokeWidth="4" strokeLinecap="round" />
            </motion.g>
          )}
        </AnimatePresence>
        <path d="M10 86 V30 a22 22 0 0 1 44 0 V86 Z" fill="var(--decor-stone, #4a4a5a)" />
        <path d="M10 86 V30 a22 22 0 0 1 44 0" fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="2" />
        <text x="32" y="48" textAnchor="middle" fontSize="12" fontWeight="800" fill="rgba(0,0,0,.45)">
          {label}
        </text>
        <ellipse cx="40" cy="86" rx="38" ry="5" fill="var(--decor-ground, #1d2a1f)" />
      </svg>
    </motion.button>
  );
}

/* ------------------------------------------------------------------ */
/* Lantern on a chain — tap or drag to swing it                         */
/* ------------------------------------------------------------------ */
export function Lantern({ style, length = 90, color = "#ffcf4a" }: { style?: MotionStyle; length?: number; color?: string }) {
  const rot = useMotionValue(0);
  const swing = (v: number) => {
    play("creak");
    void animate(rot, [v, -v * 0.7, v * 0.45, -v * 0.25, v * 0.1, 0], { duration: 2.6, ease: "easeInOut" });
  };
  return (
    <motion.div style={{ position: "absolute", top: 0, width: 44, rotate: rot, originX: 0.5, originY: 0, ...style }}>
      <div style={{ width: 2, height: length, margin: "0 auto", background: "var(--decor-thread, rgba(255,255,255,.35))" }} />
      <motion.button
        aria-label="Swing the lantern"
        className="al-decor-hit"
        style={{ width: 44, height: 60, display: "block" }}
        onTap={() => swing(28)}
        drag="x"
        dragSnapToOrigin
        dragElastic={0.3}
        onDragEnd={(_, i) => swing(Math.max(-40, Math.min(40, i.offset.x / 3)))}
      >
        <svg viewBox="0 0 44 60" width="44" height="60" style={{ overflow: "visible" }}>
          <circle cx="22" cy="34" r="26" fill={color} opacity="0.16" />
          <rect x="12" y="2" width="20" height="6" rx="2" fill="#2a2a33" />
          <path d="M8 10 h28 l-4 40 h-20 z" fill="#2a2a33" />
          <motion.path d="M12 14 h20 l-3 32 h-14 z" fill={color} animate={{ opacity: [0.75, 1, 0.85, 1] }} transition={{ duration: 0.5, repeat: Infinity, repeatType: "mirror" }} />
          <rect x="10" y="50" width="24" height="5" rx="2" fill="#2a2a33" />
        </svg>
      </motion.button>
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */
/* Eyes in the dark — blink, follow you, and dart away when tapped      */
/* ------------------------------------------------------------------ */
export function EyesInTheDark({ style }: { style?: MotionStyle }) {
  const ref = useRef<HTMLButtonElement>(null);
  const px = useSpring(0, { stiffness: 120, damping: 14 });
  const py = useSpring(0, { stiffness: 120, damping: 14 });
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const on = (e: PointerEvent) => {
      const r = ref.current?.getBoundingClientRect();
      if (!r) return;
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      const d = Math.hypot(dx, dy) || 1;
      px.set((dx / d) * 3);
      py.set((dy / d) * 3);
    };
    window.addEventListener("pointermove", on);
    return () => window.removeEventListener("pointermove", on);
  }, [px, py]);
  return (
    <motion.button
      ref={ref}
      aria-label="Something is watching"
      className="al-decor-hit"
      style={{ position: "absolute", width: 60, height: 26, ...style }}
      animate={hidden ? { opacity: 0, scale: 0.4 } : { opacity: 1, scale: 1 }}
      onTap={() => {
        setHidden(true);
        play("squeak");
        setTimeout(() => setHidden(false), 3000);
      }}
    >
      <motion.svg viewBox="0 0 60 26" width="60" height="26" animate={{ scaleY: [1, 1, 0.1, 1] }} transition={{ duration: 4, repeat: Infinity, times: [0, 0.92, 0.95, 1] }}>
        <ellipse cx="15" cy="13" rx="11" ry="9" fill="#ffe06a" />
        <ellipse cx="45" cy="13" rx="11" ry="9" fill="#ffe06a" />
        <motion.ellipse cx="15" cy="13" rx="3" ry="7" fill="#111" style={{ x: px, y: py }} />
        <motion.ellipse cx="45" cy="13" rx="3" ry="7" fill="#111" style={{ x: px, y: py }} />
      </motion.svg>
    </motion.button>
  );
}

/* ------------------------------------------------------------------ */
/* Presets                                                              */
/* ------------------------------------------------------------------ */
function useWide(min: number) {
  const [w, setW] = useState(() => typeof window !== "undefined" && window.innerWidth >= min);
  useEffect(() => {
    const on = () => setW(window.innerWidth >= min);
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, [min]);
  return w;
}

/**
 * A full-screen layer of interactive Halloween decor. On phones it stays in the corners and edges;
 * on wide screens it fills the empty side gutters with whole little scenes.
 */
export function DecorLayer({ preset }: { preset: "shop" | "trail" }) {
  const wide = useWide(1200);
  const reduce = useReducedMotion();
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="al-decor" aria-label="Decorations">
      <Cobweb corner="tl" size={wide ? 180 : 110} />
      {wide && <Cobweb corner="tr" size={170} />}
      {preset === "shop" ? (
        <>
          <Spider x={wide ? "calc(50% + 600px)" : "72%"} rest={wide ? 160 : 70} />
          {wide && (
            <>
              <Spider x="calc(50% - 640px)" rest={240} size={36} />
              <Pumpkin style={{ left: "calc(50% - 700px)", bottom: 40 }} size={110} />
              <Pumpkin style={{ left: "calc(50% - 600px)", bottom: 30 }} size={70} />
              <Candle style={{ left: "calc(50% - 520px)", bottom: 34 }} height={60} />
              <Candle style={{ left: "calc(50% - 480px)", bottom: 30 }} height={44} />
              <Candle style={{ left: "calc(50% + 590px)", bottom: 40 }} height={80} />
              <Pumpkin style={{ left: "calc(50% + 640px)", bottom: 30 }} size={96} />
              <Lantern style={{ left: "calc(50% + 580px)" }} length={260} />
            </>
          )}
          {!reduce && wide && (
            <div style={{ position: "absolute", inset: 0 }}>
              <MiniGhost startX={6} startY={45} scale={1.2} />
              <MiniGhost startX={90} startY={55} scale={1} />
            </div>
          )}
        </>
      ) : (
        <>
          {wide ? (
            <>
              <Lantern style={{ left: "calc(50% - 640px)" }} length={180} color="#9fd8ff" />
              <Lantern style={{ left: "calc(50% + 600px)" }} length={240} />
              <Tombstone style={{ left: "calc(50% - 720px)", bottom: 30 }} size={90} />
              <Tombstone style={{ left: "calc(50% - 620px)", bottom: 24 }} size={64} label="GPS" />
              <Candle style={{ left: "calc(50% - 540px)", bottom: 30 }} height={56} />
              <Pumpkin style={{ left: "calc(50% + 560px)", bottom: 28 }} size={88} />
              <Tombstone style={{ left: "calc(50% + 650px)", bottom: 26 }} size={80} label="404" />
              <EyesInTheDark style={{ left: "calc(50% - 680px)", top: "48%" }} />
              <EyesInTheDark style={{ left: "calc(50% + 620px)", top: "38%" }} />
              <Spider x="calc(50% + 700px)" rest={120} size={34} />
            </>
          ) : (
            <Spider x="80%" rest={60} size={36} />
          )}
        </>
      )}
    </div>,
    document.body,
  );
}
