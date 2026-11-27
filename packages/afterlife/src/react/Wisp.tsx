import { motion, useReducedMotion, useSpring } from "motion/react";
import { useEffect, useId, useRef } from "react";

export type WispMood = "idle" | "happy" | "offline" | "syncing" | "error" | "sleepy";

export interface WispProps {
  mood?: WispMood;
  size?: number;
  /** Eyes follow the pointer. */
  followPointer?: boolean;
  className?: string;
  title?: string;
}

// Skirt keyframes: identical command structure so the path morphs smoothly.
const SKIRT_A =
  "M14 70 C14 34 36 12 60 12 C84 12 106 34 106 70 L106 112 C100 120 94 120 88 112 C82 104 76 104 70 112 C64 120 56 120 50 112 C44 104 38 104 32 112 C26 120 20 120 14 112 Z";
const SKIRT_B =
  "M14 70 C14 34 36 12 60 12 C84 12 106 34 106 70 L106 108 C100 100 94 100 88 108 C82 116 76 116 70 108 C64 100 56 100 50 108 C44 116 38 116 32 108 C26 100 20 100 14 108 Z";

/**
 * Wisp — Afterlife Kit's original ghost mascot. Pure SVG + motion, no image assets,
 * so it works offline and themes through CSS custom properties.
 */
export function Wisp({ mood = "idle", size = 120, followPointer = true, className, title }: WispProps) {
  const reduce = useReducedMotion() ?? false;
  const ref = useRef<SVGSVGElement>(null);
  const gid = useId().replace(/:/g, "");
  const px = useSpring(0, { stiffness: 140, damping: 16 });
  const py = useSpring(0, { stiffness: 140, damping: 16 });

  useEffect(() => {
    if (!followPointer || reduce) return;
    const onMove = (e: PointerEvent) => {
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height * 0.4);
      const d = Math.hypot(dx, dy) || 1;
      const k = Math.min(1, d / 300);
      px.set((dx / d) * 3.2 * k);
      py.set((dy / d) * 3 * k);
    };
    window.addEventListener("pointermove", onMove);
    return () => window.removeEventListener("pointermove", onMove);
  }, [followPointer, reduce, px, py]);

  const ghostly = mood === "offline";
  const sleepy = mood === "sleepy" || mood === "offline";
  const bodyOpacity = ghostly ? 0.55 : 1;

  return (
    <motion.svg
      ref={ref}
      viewBox="0 0 120 140"
      width={size}
      height={(size * 140) / 120}
      className={className ? `al-wisp ${className}` : "al-wisp"}
      role="img"
      aria-label={title ?? `Wisp the ghost, ${mood}`}
      animate={reduce ? undefined : { y: [0, -6, 0] }}
      transition={{ duration: mood === "syncing" ? 1.2 : 3.2, repeat: Infinity, ease: "easeInOut" }}
      style={{ overflow: "visible" }}
    >
      <defs>
        <radialGradient id={`body-${gid}`} cx="40%" cy="30%" r="75%">
          <stop offset="0%" stopColor="var(--wisp-light, #ffffff)" />
          <stop offset="70%" stopColor="var(--wisp-body, #e9e4ff)" />
          <stop offset="100%" stopColor="var(--wisp-shade, #b9adf5)" />
        </radialGradient>
        <filter id={`glow-${gid}`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation={ghostly ? 7 : 4} result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* ground shadow */}
      <motion.ellipse
        cx="60"
        cy="134"
        rx="30"
        ry="4"
        fill="var(--wisp-shadow, rgba(0,0,0,.35))"
        initial={{ rx: 30, opacity: 0.5 }}
        animate={reduce ? undefined : { rx: [30, 24, 30], opacity: [0.5, 0.3, 0.5] }}
        transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
      />

      <g filter={`url(#glow-${gid})`} opacity={bodyOpacity}>
        <motion.path
          d={SKIRT_A}
          fill={`url(#body-${gid})`}
          initial={{ d: SKIRT_A }}
          animate={reduce ? undefined : { d: [SKIRT_A, SKIRT_B, SKIRT_A] }}
          transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
        />
        {/* little arms */}
        <motion.path
          d="M16 74 C6 78 4 86 10 90"
          stroke="var(--wisp-shade, #b9adf5)"
          strokeWidth="6"
          strokeLinecap="round"
          fill="none"
          style={{ originX: "16px", originY: "74px" }}
          animate={reduce ? undefined : mood === "happy" ? { rotate: [0, -25, 0] } : { rotate: [0, 6, 0] }}
          transition={{ duration: mood === "happy" ? 0.6 : 2.4, repeat: Infinity }}
        />
        <motion.path
          d="M104 74 C114 78 116 86 110 90"
          stroke="var(--wisp-shade, #b9adf5)"
          strokeWidth="6"
          strokeLinecap="round"
          fill="none"
          style={{ originX: "104px", originY: "74px" }}
          animate={reduce ? undefined : { rotate: [0, -6, 0] }}
          transition={{ duration: 2.4, repeat: Infinity, delay: 0.3 }}
        />
      </g>

      {/* face */}
      <motion.g style={{ x: px, y: py }}>
        {sleepy ? (
          <>
            <path d="M38 58 q7 6 14 0" stroke="var(--wisp-ink, #241b45)" strokeWidth="4" strokeLinecap="round" fill="none" />
            <path d="M68 58 q7 6 14 0" stroke="var(--wisp-ink, #241b45)" strokeWidth="4" strokeLinecap="round" fill="none" />
          </>
        ) : (
          <motion.g
            style={{ originY: "58px" }}
            animate={reduce ? undefined : { scaleY: [1, 1, 0.1, 1, 1] }}
            transition={{ duration: 4.2, repeat: Infinity, times: [0, 0.9, 0.93, 0.96, 1] }}
          >
            <ellipse cx="45" cy="57" rx="7" ry={mood === "error" ? 6 : 9} fill="var(--wisp-ink, #241b45)" />
            <ellipse cx="75" cy="57" rx="7" ry={mood === "error" ? 6 : 9} fill="var(--wisp-ink, #241b45)" />
            <circle cx="47.5" cy="53" r="2.4" fill="#fff" />
            <circle cx="77.5" cy="53" r="2.4" fill="#fff" />
          </motion.g>
        )}

        {mood === "error" && (
          <>
            <path d="M36 44 l14 4" stroke="var(--wisp-ink, #241b45)" strokeWidth="3.5" strokeLinecap="round" />
            <path d="M84 44 l-14 4" stroke="var(--wisp-ink, #241b45)" strokeWidth="3.5" strokeLinecap="round" />
          </>
        )}

        {(mood === "happy" || mood === "idle") && (
          <>
            <ellipse cx="34" cy="70" rx="6" ry="3.5" fill="var(--wisp-blush, #ff9ec7)" opacity={mood === "happy" ? 0.9 : 0.5} />
            <ellipse cx="86" cy="70" rx="6" ry="3.5" fill="var(--wisp-blush, #ff9ec7)" opacity={mood === "happy" ? 0.9 : 0.5} />
          </>
        )}

        {/* mouth */}
        {mood === "syncing" ? (
          <motion.ellipse
            cx="60"
            cy="74"
            rx="5"
            fill="var(--wisp-ink, #241b45)"
            initial={{ ry: 5 }}
            animate={reduce ? { ry: 6 } : { ry: [4, 7, 4] }}
            transition={{ duration: 0.8, repeat: Infinity }}
          />
        ) : mood === "error" ? (
          <path d="M50 78 q10 -8 20 0" stroke="var(--wisp-ink, #241b45)" strokeWidth="4" strokeLinecap="round" fill="none" />
        ) : sleepy ? (
          <ellipse cx="60" cy="75" rx="4" ry="3" fill="var(--wisp-ink, #241b45)" />
        ) : (
          <path
            d={mood === "happy" ? "M48 70 q12 14 24 0 z" : "M50 71 q10 9 20 0"}
            stroke="var(--wisp-ink, #241b45)"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill={mood === "happy" ? "var(--wisp-ink, #241b45)" : "none"}
          />
        )}
      </motion.g>

      {/* mood props */}
      {mood === "error" && (
        <motion.path
          d="M98 36 q5 8 0 11 q-5 -3 0 -11 z"
          fill="var(--wisp-tear, #7cd4ff)"
          animate={reduce ? undefined : { y: [0, 6, 0], opacity: [1, 0.6, 1] }}
          transition={{ duration: 1.4, repeat: Infinity }}
        />
      )}
      {sleepy && !reduce &&
        [0, 1, 2].map((i) => (
          <motion.text
            key={i}
            aria-hidden
            x="96"
            y="30"
            fontSize={10 + i * 3}
            fontWeight={700}
            fill="var(--wisp-body, #e9e4ff)"
            initial={{ opacity: 0, x: 96, y: 34 }}
            animate={{ opacity: [0, 1, 0], x: [96, 104 + i * 4, 112 + i * 6], y: [34, 20 - i * 6, 6 - i * 8] }}
            transition={{ duration: 3, repeat: Infinity, delay: i * 1 }}
          >
            z
          </motion.text>
        ))}
      {mood === "syncing" && !reduce && (
        <motion.g
          style={{ originX: "60px", originY: "64px" }}
          animate={{ rotate: 360 }}
          transition={{ duration: 1.6, repeat: Infinity, ease: "linear" }}
        >
          <circle cx="60" cy="0" r="4" fill="var(--accent, #9dff7a)" />
          <circle cx="60" cy="128" r="3" fill="var(--accent-2, #c77dff)" />
        </motion.g>
      )}
      {mood === "happy" && !reduce &&
        [0, 1, 2, 3].map((i) => (
          <motion.path
            key={i}
            d="M0 -4 L1.2 -1.2 L4 0 L1.2 1.2 L0 4 L-1.2 1.2 L-4 0 L-1.2 -1.2 Z"
            fill="var(--accent, #9dff7a)"
            initial={{ x: 60, y: 60, scale: 0, opacity: 0 }}
            animate={{
              x: [60, 60 + Math.cos(i * 1.57 + 0.7) * 62],
              y: [60, 60 + Math.sin(i * 1.57 + 0.7) * 62],
              scale: [0, 1.4, 0],
              opacity: [0, 1, 0],
            }}
            transition={{ duration: 1.4, repeat: Infinity, repeatDelay: 1.2, delay: i * 0.12 }}
          />
        ))}
    </motion.svg>
  );
}
