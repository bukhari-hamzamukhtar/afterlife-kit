import jsQR from "jsqr";
import { AnimatePresence, motion } from "motion/react";
import QRCode from "qrcode";
import { useEffect, useRef, useState } from "react";
import { Sheet, play, useToast } from "@afterlife/kit";
import { addFriend, friendLink, parseFriend, publicOf, removeFriend, useFriends, useMe } from "./people";
import type { PublicProfile } from "./identity";

function Scanner({ onCode }: { onCode: (s: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    let stream: MediaStream | null = null;
    let raf = 0;
    let stopped = false;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (stopped) return;
        video.current!.srcObject = stream;
        await video.current!.play();
        const tick = () => {
          const v = video.current;
          if (!v || stopped) return;
          if (v.videoWidth) {
            canvas.width = v.videoWidth;
            canvas.height = v.videoHeight;
            ctx.drawImage(v, 0, 0);
            const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const code = jsQR(img.data, img.width, img.height);
            if (code?.data) {
              onCode(code.data);
              return;
            }
          }
          raf = requestAnimationFrame(tick);
        };
        tick();
      } catch {
        setErr("Camera unavailable. Paste their link below instead.");
      }
    })();
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [onCode]);
  return (
    <div className="scanner">
      {err ? <div className="al-sub">{err}</div> : <video ref={video} playsInline muted />}
      <motion.div className="scan-line" animate={{ top: ["8%", "88%", "8%"] }} transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }} />
    </div>
  );
}

export function FriendsSheet({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded?: (p: PublicProfile) => void }) {
  const me = useMe();
  const friends = useFriends();
  const toast = useToast();
  const [qr, setQr] = useState("");
  const [scan, setScan] = useState(false);
  const [paste, setPaste] = useState("");
  const link = me ? friendLink(publicOf(me)) : "";

  useEffect(() => {
    if (open && link) QRCode.toDataURL(link, { margin: 1, width: 440, color: { dark: "#0a1018", light: "#eaf4ff" } }).then(setQr, () => setQr(""));
    if (!open) setScan(false);
  }, [open, link]);

  const accept = (s: string) => {
    const p = parseFriend(s);
    setScan(false);
    if (!p) {
      play("moan");
      toast("That code isn't a Ghost Trail friend code", "error");
      return;
    }
    const r = addFriend(p);
    play(r === "added" ? "chime" : "pop");
    toast(r === "added" ? `${p.name} is now your friend` : r === "self" ? "That's you!" : `${p.name} is already a friend`, r === "added" ? "happy" : "idle");
    if (r === "added") onAdded?.(p);
    setPaste("");
  };

  return (
    <Sheet open={open} onClose={onClose} title="Friends">
      <div className="friend-me">
        <AnimatePresence mode="wait">
          {scan ? (
            <motion.div key="scan" initial={{ opacity: 0, rotateY: -90 }} animate={{ opacity: 1, rotateY: 0 }} exit={{ opacity: 0, rotateY: 90 }}>
              <Scanner onCode={accept} />
            </motion.div>
          ) : (
            <motion.div key="qr" initial={{ opacity: 0, rotateY: 90 }} animate={{ opacity: 1, rotateY: 0 }} exit={{ opacity: 0, rotateY: -90 }} style={{ display: "grid", justifyItems: "center", gap: 6 }}>
              {qr && <img src={qr} width={200} height={200} alt="Your friend code" style={{ borderRadius: 16 }} />}
              <div className="al-sub">Your code, {me?.name}. Friends scan it once.</div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div className="action-pair" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, margin: "14px 0" }}>
        <button className="al-btn al-btn--primary" onClick={() => setScan((s) => !s)}>
          {scan ? "Show my code" : "Scan a friend"}
        </button>
        <button
          className="al-btn"
          onClick={async () => {
            if (navigator.share) await navigator.share({ title: "Add me on Ghost Trail", url: link }).catch(() => {});
            else {
              await navigator.clipboard.writeText(link).catch(() => {});
              toast("Friend link copied");
            }
          }}
        >
          Share my link
        </button>
      </div>
      <form
        style={{ display: "flex", gap: 8 }}
        onSubmit={(e) => {
          e.preventDefault();
          if (paste.trim()) accept(paste);
        }}
      >
        <input className="al-input" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="…or paste a friend's link" aria-label="Friend link" />
        <button className="al-btn" style={{ flex: "none" }}>
          Add
        </button>
      </form>
      <h3 style={{ fontSize: 20, marginTop: 18 }}>Your friends · {friends.length}</h3>
      <ul className="al-list">
        {friends.map((f) => (
          <motion.li key={f.id} layout initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}>
            <div className="cp-row">
              <span className="dot-avatar" style={{ background: f.color, width: 34, height: 34, fontSize: 14 }}>
                {f.name.slice(0, 1)}
              </span>
              <span className="al-title">{f.name}</span>
              <button className="al-iconbtn" aria-label={`Remove ${f.name}`} onClick={() => removeFriend(f.id)}>
                ×
              </button>
            </div>
          </motion.li>
        ))}
      </ul>
    </Sheet>
  );
}
