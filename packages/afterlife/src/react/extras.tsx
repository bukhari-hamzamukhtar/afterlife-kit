import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { play, setAmbient, useSoundEnabled } from "./sound";

/* ------------------------------------------------------------------ */
/* Cauldron — the kit's "working on it" moment                          */
/* ------------------------------------------------------------------ */
export function Cauldron({ label, size = 120 }: { label?: ReactNode; size?: number }) {
  useEffect(() => {
    play("bubble");
    const t = setInterval(() => play("bubble"), 900);
    return () => clearInterval(t);
  }, []);
  return (
    <div style={{ display: "grid", justifyItems: "center", gap: 10 }}>
      <svg viewBox="0 0 120 120" width={size} height={size} style={{ overflow: "visible" }}>
        {[0, 1, 2, 3, 4].map((i) => (
          <motion.circle
            key={i}
            cx={40 + i * 10}
            cy={44}
            r={5 + (i % 2) * 3}
            fill="var(--accent, #9dff7a)"
            initial={{ cy: 50, opacity: 0 }}
            animate={{ cy: [50, 12 - i * 3], opacity: [0, 0.9, 0], scale: [0.6, 1.2, 0.4] }}
            transition={{ duration: 1.2 + i * 0.15, repeat: Infinity, delay: i * 0.22, ease: "easeOut" }}
          />
        ))}
        <ellipse cx="60" cy="52" rx="40" ry="9" fill="var(--accent, #9dff7a)" opacity="0.8" />
        <path d="M16 52 Q14 100 60 104 Q106 100 104 52 Z" fill="#1b1726" />
        <path d="M18 56 Q20 92 60 98" stroke="rgba(255,255,255,.12)" strokeWidth="3" fill="none" />
        <rect x="10" y="46" width="100" height="10" rx="5" fill="#2a2438" />
        <path d="M30 104 l-6 12 M90 104 l6 12" stroke="#2a2438" strokeWidth="6" strokeLinecap="round" />
        <motion.g animate={{ opacity: [0.6, 1, 0.7] }} transition={{ duration: 0.3, repeat: Infinity, repeatType: "mirror" }}>
          <path d="M44 118 q6 -14 16 -18 q10 4 16 18 z" fill="#ff8a2a" />
          <path d="M52 118 q4 -8 8 -11 q4 3 8 11 z" fill="#ffd34a" />
        </motion.g>
      </svg>
      {label && <div className="al-sub" style={{ textAlign: "center", whiteSpace: "normal" }}>{label}</div>}
    </div>
  );
}

/** Full-screen cauldron overlay for longer work (loading samples, downloading a map…). */
export function Brewing({ open, label }: { open: boolean; label: ReactNode }) {
  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="al-brewing"
          role="status"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.4 } }}
        >
          <motion.div initial={{ scale: 0.7, y: 30 }} animate={{ scale: 1, y: 0 }} transition={{ type: "spring", stiffness: 180, damping: 14 }}>
            <Cauldron label={label} size={150} />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/* ------------------------------------------------------------------ */
/* Sound + music switch                                                 */
/* ------------------------------------------------------------------ */
export function SoundToggle() {
  const [on, setOn] = useSoundEnabled();
  const [music, setMusic] = useState(false);
  return (
    <motion.button
      className="al-iconbtn"
      aria-label={on ? (music ? "Sound and haunt music on. Tap to mute" : "Sound on. Tap for haunt music") : "Sound off. Tap to turn on"}
      whileTap={{ scale: 0.88 }}
      onClick={() => {
        if (!on) {
          setOn(true);
          setTimeout(() => play("chime"), 50);
        } else if (!music) {
          setMusic(true);
          setAmbient(true);
          play("organ");
        } else {
          setMusic(false);
          setAmbient(false);
          setOn(false);
        }
      }}
    >
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
        <path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor" />
        {on ? (
          <>
            <motion.path d="M16 9a4 4 0 0 1 0 6" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} />
            {music && <motion.path d="M18.5 6.5a8 8 0 0 1 0 11" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} />}
          </>
        ) : (
          <path d="M16 9l5 6M21 9l-5 6" />
        )}
      </svg>
    </motion.button>
  );
}

/* ------------------------------------------------------------------ */
/* Photo capture: camera or gallery → small JPEG data URL, all offline   */
/* ------------------------------------------------------------------ */
export async function compressImage(file: File, max = 720, quality = 0.62): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * k);
    c.height = Math.round(img.height * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", quality);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function PhotoCapture({ value, onChange, label = "Add a photo" }: { value: string | null; onChange: (dataUrl: string | null) => void; label?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="al-photo">
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          setBusy(true);
          play("shutter");
          try {
            onChange(await compressImage(f));
          } finally {
            setBusy(false);
            e.target.value = "";
          }
        }}
      />
      <AnimatePresence mode="wait">
        {busy ? (
          <motion.div key="busy" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <Cauldron size={70} label="Developing…" />
          </motion.div>
        ) : value ? (
          <motion.div key="img" className="al-photo-thumb" initial={{ opacity: 0, scale: 0.8, rotate: -6 }} animate={{ opacity: 1, scale: 1, rotate: -2 }}>
            <img src={value} alt="Attached proof" />
            <button type="button" className="al-iconbtn" aria-label="Remove photo" onClick={() => onChange(null)}>
              ×
            </button>
          </motion.div>
        ) : (
          <motion.button key="btn" type="button" className="al-btn al-btn--block" onClick={() => input.current?.click()} whileTap={{ scale: 0.96 }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
              <circle cx="12" cy="13" r="3.5" />
            </svg>
            {label}
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Tap-to-enlarge photo. */
export function PhotoThumb({ src, size = 44 }: { src: string; size?: number }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="al-photo-mini" style={{ width: size, height: size }} onClick={(e) => { e.stopPropagation(); play("shutter"); setOpen(true); }} aria-label="View photo">
        <img src={src} alt="" />
      </button>
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div className="al-lightbox" onClick={() => setOpen(false)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <motion.img src={src} alt="Photo" initial={{ scale: 0.6, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0.6, rotate: 8 }} transition={{ type: "spring", stiffness: 220, damping: 18 }} />
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
}
