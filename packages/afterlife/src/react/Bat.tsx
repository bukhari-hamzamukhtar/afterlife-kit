import { motion, useReducedMotion } from "motion/react";
import type { WispProps } from "./Wisp";

// Wing keyframes share one command structure so they morph smoothly.
const WING_L_UP = "M44 66 C30 40 10 34 2 46 C10 48 12 54 10 60 C18 58 22 64 20 70 C28 66 34 70 36 76 Z";
const WING_L_DOWN = "M44 66 C28 70 10 84 4 100 C12 96 18 98 20 104 C24 96 30 96 34 100 C34 92 38 86 42 82 Z";
const WING_R_UP = "M76 66 C90 40 110 34 118 46 C110 48 108 54 110 60 C102 58 98 64 100 70 C92 66 86 70 84 76 Z";
const WING_R_DOWN = "M76 66 C92 70 110 84 116 100 C108 96 102 98 100 104 C96 96 90 96 86 100 C86 92 82 86 78 82 Z";

/**
 * Nyx — Ghost Trail's original bat mascot. Same props and moods as Wisp, so it drops into the kit's mascot slot.
 * Offline, Nyx hangs upside down and sleeps.
 */
export function Bat({ mood = "idle", size = 120, className, title }: WispProps) {
  const reduce = useReducedMotion() ?? false;
  const sleeping = mood === "offline" || mood === "sleepy";
  const flapDur = mood === "syncing" || mood === "happy" ? 0.28 : 0.9;

  return (
    <motion.svg
      viewBox="0 0 120 140"
      width={size}
      height={(size * 140) / 120}
      className={className ? `al-wisp al-bat ${className}` : "al-wisp al-bat"}
      role="img"
      aria-label={title ?? `Nyx the bat, ${mood}`}
      style={{ overflow: "visible", originX: "50%", originY: "40%" }}
      initial={false}
      animate={reduce ? { rotate: sleeping ? 180 : 0 } : sleeping ? { rotate: 180, y: [0, 3, 0] } : { rotate: 0, y: [0, -7, 0] }}
      transition={{ rotate: { type: "spring", stiffness: 140, damping: 14 }, y: { duration: sleeping ? 3 : 1.6, repeat: Infinity, ease: "easeInOut" } }}
    >
      {/* perch line when hanging */}
      {sleeping && <line x1="40" y1="128" x2="80" y2="128" stroke="var(--bat-wing, #3b3357)" strokeWidth="4" strokeLinecap="round" />}

      {/* wings */}
      {sleeping ? (
        <>
          <path d="M44 62 C34 70 34 92 46 102 C48 90 50 78 50 66 Z" fill="var(--bat-wing, #3b3357)" />
          <path d="M76 62 C86 70 86 92 74 102 C72 90 70 78 70 66 Z" fill="var(--bat-wing, #3b3357)" />
        </>
      ) : (
        <>
          <motion.path
            fill="var(--bat-wing, #3b3357)"
            initial={{ d: WING_L_UP }}
            animate={reduce ? { d: WING_L_UP } : { d: [WING_L_UP, WING_L_DOWN, WING_L_UP] }}
            transition={{ duration: flapDur, repeat: Infinity, ease: "easeInOut" }}
          />
          <motion.path
            fill="var(--bat-wing, #3b3357)"
            initial={{ d: WING_R_UP }}
            animate={reduce ? { d: WING_R_UP } : { d: [WING_R_UP, WING_R_DOWN, WING_R_UP] }}
            transition={{ duration: flapDur, repeat: Infinity, ease: "easeInOut" }}
          />
        </>
      )}

      {/* ears */}
      <path d="M44 46 L40 22 L56 40 Z" fill="var(--bat-body, #4a4170)" />
      <path d="M76 46 L80 22 L64 40 Z" fill="var(--bat-body, #4a4170)" />
      <path d="M45 42 L43 30 L51 39 Z" fill="var(--bat-ear, #ff9ec7)" opacity="0.7" />
      <path d="M75 42 L77 30 L69 39 Z" fill="var(--bat-ear, #ff9ec7)" opacity="0.7" />

      {/* body */}
      <ellipse cx="60" cy="66" rx="22" ry="26" fill="var(--bat-body, #4a4170)" />
      <ellipse cx="60" cy="74" rx="13" ry="14" fill="var(--bat-belly, #6a5f98)" />

      {/* face */}
      {sleeping ? (
        <>
          <path d="M48 62 q5 4 10 0" stroke="var(--bat-eye, #fff4c2)" strokeWidth="3" strokeLinecap="round" fill="none" />
          <path d="M62 62 q5 4 10 0" stroke="var(--bat-eye, #fff4c2)" strokeWidth="3" strokeLinecap="round" fill="none" />
        </>
      ) : (
        <motion.g
          style={{ originY: "60px" }}
          animate={reduce ? undefined : { scaleY: [1, 1, 0.1, 1, 1] }}
          transition={{ duration: 3.6, repeat: Infinity, times: [0, 0.9, 0.93, 0.96, 1] }}
        >
          <circle cx="52" cy="60" r={mood === "error" ? 6 : 7.5} fill="var(--bat-eye, #fff4c2)" />
          <circle cx="68" cy="60" r={mood === "error" ? 6 : 7.5} fill="var(--bat-eye, #fff4c2)" />
          <circle cx="53" cy="61" r="3.4" fill="#1a1530" />
          <circle cx="69" cy="61" r="3.4" fill="#1a1530" />
          <circle cx="54.2" cy="59" r="1.2" fill="#fff" />
          <circle cx="70.2" cy="59" r="1.2" fill="#fff" />
        </motion.g>
      )}
      {mood === "error" && (
        <>
          <path d="M45 50 l10 4" stroke="var(--bat-eye, #fff4c2)" strokeWidth="3" strokeLinecap="round" />
          <path d="M75 50 l-10 4" stroke="var(--bat-eye, #fff4c2)" strokeWidth="3" strokeLinecap="round" />
        </>
      )}
      {/* mouth + fangs */}
      {mood === "happy" ? (
        <path d="M53 70 q7 8 14 0 z" fill="#1a1530" />
      ) : mood === "syncing" ? (
        <ellipse cx="60" cy="72" rx="3.5" ry="4" fill="#1a1530" />
      ) : (
        <path d={mood === "error" ? "M54 74 q6 -5 12 0" : "M54 70 q6 5 12 0"} stroke="#1a1530" strokeWidth="2.5" strokeLinecap="round" fill="none" />
      )}
      {!sleeping && (
        <>
          <path d="M55 71 l1.6 4 l1.6 -3.6 z" fill="#fff" />
          <path d="M62 71 l1.6 4 l1.6 -3.6 z" fill="#fff" />
        </>
      )}
      {(mood === "happy" || mood === "idle") && !sleeping && (
        <>
          <ellipse cx="45" cy="70" rx="4" ry="2.5" fill="var(--bat-ear, #ff9ec7)" opacity="0.6" />
          <ellipse cx="75" cy="70" rx="4" ry="2.5" fill="var(--bat-ear, #ff9ec7)" opacity="0.6" />
        </>
      )}

      {/* feet */}
      <path d="M54 90 l-2 6 M66 90 l2 6" stroke="var(--bat-wing, #3b3357)" strokeWidth="3" strokeLinecap="round" />

      {sleeping && !reduce &&
        [0, 1, 2].map((i) => (
          <motion.text
            key={i}
            aria-hidden
            x="20"
            y="30"
            fontSize={10 + i * 3}
            fontWeight={700}
            fill="var(--bat-eye, #fff4c2)"
            style={{ rotate: 180 }}
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 1, 0], x: [24, 16 - i * 4, 8 - i * 6], y: [40, 26 + i * 4, 12] }}
            transition={{ duration: 3, repeat: Infinity, delay: i }}
          >
            z
          </motion.text>
        ))}
    </motion.svg>
  );
}
