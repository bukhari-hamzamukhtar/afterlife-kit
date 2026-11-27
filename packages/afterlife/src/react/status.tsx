import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { useAfterlife, useOnline, useSyncStatus } from "./provider";
import { Sheet, useToast } from "./ui";
import { Mascot } from "./scare";
import type { WispMood } from "./Wisp";

export interface StatusCopy {
  offlineTitle: string;
  offlineBody: (pending: number) => string;
  backOnline: string;
}

export const defaultCopy: StatusCopy = {
  offlineTitle: "Ghost Mode",
  offlineBody: (n) =>
    n === 0
      ? "The network is dead. Keep working — everything stays on this device."
      : `The network is dead. ${n} change${n === 1 ? "" : "s"} waiting to rise again.`,
  backOnline: "The network rose from the grave. All synced.",
};

/** Banner that slides in when the device goes offline. */
export function GhostModeBanner({ copy = defaultCopy }: { copy?: StatusCopy }) {
  const online = useOnline();
  const status = useSyncStatus();
  const toast = useToast();
  const wasOffline = useRef(false);

  useEffect(() => {
    if (!online) wasOffline.current = true;
    else if (wasOffline.current && status.state === "synced") {
      wasOffline.current = false;
      toast(copy.backOnline, "happy");
    }
  }, [online, status.state, toast, copy]);

  return (
    <AnimatePresence initial={false}>
      {!online && (
        <motion.div
          className="al-banner"
          role="status"
          initial={{ opacity: 0, height: 0, marginBottom: 0, y: -10 }}
          animate={{ opacity: 1, height: "auto", marginBottom: 12, y: 0 }}
          exit={{ opacity: 0, height: 0, marginBottom: 0 }}
          transition={{ type: "spring", stiffness: 300, damping: 30 }}
        >
          <Mascot mood="offline" size={46} followPointer={false} />
          <div>
            <b>{copy.offlineTitle}</b>
            <span className="al-sub">{copy.offlineBody(status.pending)}</span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function moodFor(state: string, online: boolean): WispMood {
  if (!online) return "offline";
  if (state === "syncing") return "syncing";
  if (state === "error") return "error";
  return "idle";
}

/** Compact sync status chip. Tapping it opens the share sheet. */
export function SyncPill() {
  const online = useOnline();
  const status = useSyncStatus();
  const [open, setOpen] = useState(false);
  const state = online ? status.state : "offline";
  const label =
    state === "offline"
      ? status.pending
        ? `${status.pending} waiting`
        : "Ghost Mode"
      : state === "syncing"
        ? "Summoning…"
        : state === "error"
          ? "Retrying"
          : "Synced";
  return (
    <>
      <motion.button
        className="al-pill"
        onClick={() => setOpen(true)}
        aria-label={`Sync status: ${label}. Link another device`}
        whileTap={{ scale: 0.94 }}
        layout
      >
        <Mascot mood={moodFor(state, online)} size={26} followPointer={false} />
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={label}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
          >
            {label}
          </motion.span>
        </AnimatePresence>
      </motion.button>
      <ShareSpace open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** QR code + link so a second device can join the same space. */
export function ShareSpace({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { shareUrl } = useAfterlife();
  const status = useSyncStatus();
  const online = useOnline();
  const toast = useToast();
  const [qr, setQr] = useState<string>("");

  useEffect(() => {
    if (!open) return;
    QRCode.toDataURL(shareUrl, {
      margin: 1,
      width: 480,
      color: { dark: "#120e24", light: "#f3f0ff" },
    }).then(setQr, () => setQr(""));
  }, [open, shareUrl]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast("Link copied. Send it to your other phone.");
    } catch {
      toast("Couldn't copy — long-press the link instead.", "error");
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Link another device">
      <p className="al-muted" style={{ marginTop: -6 }}>
        Scan this on another phone. Both devices share the same records and keep working offline — changes merge when
        either one finds a signal.
      </p>
      <div style={{ display: "grid", placeItems: "center", margin: "18px 0" }}>
        {qr ? (
          <motion.img
            src={qr}
            alt="QR code to join this space"
            width={220}
            height={220}
            style={{ borderRadius: 18 }}
            initial={{ opacity: 0, scale: 0.9, rotate: -3 }}
            animate={{ opacity: 1, scale: 1, rotate: 0 }}
          />
        ) : (
          <Mascot mood="syncing" size={80} />
        )}
      </div>
      <button className="al-btn al-btn--block" onClick={copy}>
        Copy link
      </button>
      <p className="al-sub" style={{ textAlign: "center", marginTop: 14 }}>
        {online ? "Online" : "Offline"} · {status.pending} unsynced change{status.pending === 1 ? "" : "s"}
        {status.lastSyncedAt ? ` · last synced ${new Date(status.lastSyncedAt).toLocaleTimeString()}` : ""}
      </p>
    </Sheet>
  );
}
