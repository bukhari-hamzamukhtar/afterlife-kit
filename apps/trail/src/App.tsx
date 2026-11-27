import { AnimatePresence, motion, type Variants } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import {
  EmptyState,
  Fab,
  GhostModeBanner,
  Mascot,
  PageTransition,
  ScareAlarm,
  ScareTransitions,
  ShareSpace,
  Sheet,
  SpaceSwitcher,
  StaggerList,
  SyncPill,
  TabBar,
  ThemeToggle,
  navigate,
  newId,
  useAfterlife,
  useCollection,
  useDoc,
  useMutate,
  useRoute,
  useSpaces,
  useToast,
} from "@afterlife/kit";
import {
  GRACE_MS,
  checkinsOf,
  memberState,
  nextCheckpoint,
  orderCheckpoints,
  project,
  type Checkin,
  type CheckinStatus,
  type Checkpoint,
  type MemberState,
} from "./logic";
import { loadSample } from "./sample";

/* ---------------- data ---------------- */
type MemberDoc = { name: string; color: string };
type Member = MemberDoc & { id: string };
const COLORS = ["#ff7ab6", "#7cc8ff", "#8ef0a7", "#ffb547", "#c9a7ff", "#ff8a5c"];

function useTrip() {
  const members = useCollection<MemberDoc>("members") as Member[];
  const rawCps = useCollection<{ name: string; eta: number; lat?: number; lng?: number }>("checkpoints");
  const rawCheckins = useCollection<Omit<Checkin, "id">>("checkins");
  const trip = useDoc<{ name: string }>("settings", "trip");
  const checkpoints = useMemo(() => orderCheckpoints(rawCps as Checkpoint[]), [rawCps]);
  const checkins = rawCheckins as Checkin[];
  return { members, checkpoints, checkins, tripName: trip?.name };
}

function useNow(ms = 20_000) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

const mins = (ms: number) => {
  const m = Math.round(ms / 60_000);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
};
const ago = (t: number, now: number) => (now - t < 60_000 ? "just now" : `${mins(now - t)} ago`);
const clock = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

/* ---------------- icons ---------------- */
const I = {
  party: (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5" />
      <path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.8c2 .7 3.2 2.4 3.6 5.2" />
    </svg>
  ),
  map: (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden>
      <path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z" />
      <path d="M9 4v14M15 6v14" />
    </svg>
  ),
  plan: (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="M5 21V4M5 4h11l-2 4 2 4H5" />
    </svg>
  ),
};

/* ---------------- app ---------------- */
export function App() {
  const route = useRoute();
  const tab = route.segments[0] === "map" ? "map" : route.segments[0] === "plan" ? "plan" : "party";
  const { tripName, members } = useTrip();
  const { current, spaces, rename } = useSpaces();
  const [checkingIn, setCheckingIn] = useState(false);

  useEffect(() => {
    const local = spaces.find((s) => s.id === current);
    if (local && tripName && local.name !== tripName) rename(current, tripName);
  }, [tripName, current, spaces, rename]);

  return (
    <div className="al-shell">
      <header className="al-topbar">
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 className="al-brand">Ghost Trail</h1>
          <SpaceSwitcher noun="trip" label={tripName} />
        </div>
        <div className="al-topbar-actions">
          <ThemeToggle />
          <SyncPill />
        </div>
      </header>
      <GhostModeBanner />
      <ScareTransitions route={route} character="bats" />
      <PageTransition route={route}>{tab === "map" ? <MapScreen /> : tab === "plan" ? <PlanScreen /> : <PartyScreen />}</PageTransition>
      {members.length > 0 && <Fab onClick={() => setCheckingIn(true)}>✓ Check in</Fab>}
      <CheckinSheet open={checkingIn} onClose={() => setCheckingIn(false)} />
      <Alarms />
      <TabBar
        active={tab}
        onSelect={(id) => navigate(id === "party" ? "/" : `/${id}`)}
        tabs={[
          { id: "party", label: "Party", icon: I.party },
          { id: "map", label: "Map", icon: I.map },
          { id: "plan", label: "Plan", icon: I.plan },
        ]}
      />
    </div>
  );
}

/* ---------------- party ---------------- */
function stateLabel(s: MemberState, now: number): string {
  switch (s.kind) {
    case "overdue":
      return `${mins(s.lateBy)} overdue · ${s.next.name}`;
    case "help":
      return "Needs help";
    case "safe-out":
      return "Turned back safely";
    case "finished":
      return "Made it";
    default:
      return s.next ? `Next: ${s.next.name} by ${clock(s.next.eta)}` : "On track";
  }
}

function PartyScreen() {
  const { members, checkpoints, checkins } = useTrip();
  const now = useNow();
  const states = members.map((m) => ({ m, s: memberState(m.id, checkpoints, checkins, now, GRACE_MS) }));
  const danger = states.filter((x) => x.s.kind === "overdue" || x.s.kind === "help");

  if (members.length === 0)
    return (
      <EmptyState title="No one on the trail yet">
        Plan the trip before you lose signal: add your party and checkpoints in Plan.
        <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap", marginTop: 14 }}>
          <SampleButton />
          <button className="al-btn" onClick={() => navigate("/plan")}>
            Plan a trip
          </button>
        </div>
      </EmptyState>
    );

  return (
    <div className="al-split">
      <div className="al-aside">
        <motion.section
          className={`status-card ${danger.length ? "alert" : ""}`}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          key={danger.length ? "alert" : "ok"}
        >
          <Mascot mood={danger.length ? "error" : "happy"} size={72} followPointer={false} />
          <div>
            <h2>
              {danger.length === 0
                ? "All souls accounted for"
                : danger.length === 1
                  ? `${danger[0]!.m.name} ${danger[0]!.s.kind === "help" ? "needs help" : "is overdue"}`
                  : `${danger.length} people need attention`}
            </h2>
            <div className="al-sub" style={{ whiteSpace: "normal" }}>
              {danger.length === 0
                ? `${members.length} on the trail. Every check-in spreads whenever any phone finds a signal.`
                : danger.map((d) => `${d.m.name}: ${stateLabel(d.s, now)}`).join(" · ")}
            </div>
          </div>
        </motion.section>
        <div className="al-card al-sub" style={{ whiteSpace: "normal", lineHeight: 1.5 }}>
          Overdue means {Math.round(GRACE_MS / 60000)} minutes past a checkpoint's ETA with no check-in. Share the trip
          link with someone at home: their phone sees the same alarm.
        </div>
      </div>
      <StaggerList>
        {states
          .sort((a, b) => rank(a.s) - rank(b.s) || a.m.name.localeCompare(b.m.name))
          .map(({ m, s }) => {
            const mine = checkinsOf(m.id, checkins);
            const last = mine[mine.length - 1];
            const reached = new Set(mine.map((c) => c.checkpoint));
            return (
              <div key={m.id} className={`member ${s.kind}`}>
                <span className="dot-avatar" style={{ background: m.color }}>
                  {m.name.slice(0, 1).toUpperCase()}
                  {(s.kind === "overdue" || s.kind === "help") && (
                    <motion.span
                      style={{ position: "absolute", inset: -4, borderRadius: "50%", border: "3px solid var(--danger)" }}
                      animate={{ scale: [1, 1.35], opacity: [0.9, 0] }}
                      transition={{ duration: 1.2, repeat: Infinity }}
                    />
                  )}
                </span>
                <span className="al-grow">
                  <span className="al-title">{m.name}</span>
                  <span className="al-sub">
                    {last ? `Checked in ${ago(last.at, now)}${last.note ? ` · “${last.note}”` : ""}` : "No check-ins yet"}
                  </span>
                  <span className="progress-dots" aria-label={`${reached.size} of ${checkpoints.length} checkpoints`}>
                    {checkpoints.map((c) => (
                      <motion.span
                        key={c.id}
                        initial={false}
                        animate={{ background: reached.has(c.id) ? m.color : "var(--line)" }}
                        title={c.name}
                      />
                    ))}
                  </span>
                  <span className={`chip ${s.kind}`} style={{ display: "inline-block", marginTop: 8 }}>
                    {stateLabel(s, now)}
                  </span>
                </span>
              </div>
            );
          })}
      </StaggerList>
    </div>
  );
}

const rank = (s: MemberState) => ({ help: 0, overdue: 1, "on-track": 2, "safe-out": 3, finished: 4 })[s.kind];

function SampleButton() {
  const { put } = useMutate();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <button
      className="al-btn al-btn--primary"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await loadSample(put);
        toast("A party has been summoned to the ridge", "happy");
      }}
    >
      {busy ? "Summoning…" : "Try a sample trip"}
    </button>
  );
}

/* ---------------- alarms (Requirement 4.7) ---------------- */
function Alarms() {
  const { members, checkpoints, checkins } = useTrip();
  const { space } = useAfterlife();
  const now = useNow(15_000);
  const key = `trail:seen:${space}`;
  const [seen, setSeen] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? "[]") as string[];
    } catch {
      return [];
    }
  });
  type Alert = { id: string; m: Member; s: Extract<MemberState, { kind: "overdue" | "help" }> };
  const alerts = members.flatMap((m): Alert[] => {
    const s = memberState(m.id, checkpoints, checkins, now, GRACE_MS);
    if (s.kind === "overdue") return [{ id: `overdue:${m.id}:${s.next.id}`, m, s }];
    if (s.kind === "help") return [{ id: `help:${m.id}:${s.at.id}`, m, s }];
    return [];
  });
  const next = alerts.find((a) => !seen.includes(a.id));
  const dismiss = () => {
    if (!next) return;
    const all = [...seen, next.id];
    setSeen(all);
    try {
      localStorage.setItem(key, JSON.stringify(all));
    } catch {
      /* ignore */
    }
  };
  return (
    <ScareAlarm
      open={!!next}
      title={next ? (next.s.kind === "help" ? `${next.m.name} needs help` : `${next.m.name} missed ${next.s.kind === "overdue" ? next.s.next.name : ""}`) : ""}
      action="I'm on it"
      onDismiss={dismiss}
    >
      {next?.s.kind === "overdue" && (
        <>
          Expected at {next.s.next.name} by {clock(next.s.next.eta)}, now {mins(next.s.lateBy)} late.
          <br />
          Last seen {(() => {
            const mine = checkinsOf(next.m.id, checkins);
            const l = mine[mine.length - 1];
            return l ? `${ago(l.at, now)}${l.note ? `: “${l.note}”` : ""}` : "never";
          })()}
        </>
      )}
      {next?.s.kind === "help" && <>Sent {ago(next.s.at.at, now)}{next.s.at.note ? `: “${next.s.at.note}”` : ""}</>}
    </ScareAlarm>
  );
}

/* ---------------- check-in (Requirement 2) ---------------- */
function getPosition(): Promise<{ lat: number; lng: number } | null> {
  return new Promise((resolve) => {
    if (!("geolocation" in navigator)) return resolve(null);
    const t = setTimeout(() => resolve(null), 8000);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        clearTimeout(t);
        resolve({ lat: p.coords.latitude, lng: p.coords.longitude });
      },
      () => {
        clearTimeout(t);
        resolve(null);
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60_000 },
    );
  });
}

function CheckinSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { members, checkpoints, checkins } = useTrip();
  const { space } = useAfterlife();
  const { put } = useMutate();
  const toast = useToast();
  const meKey = `trail:me:${space}`;
  const [me, setMe] = useState<string>(() => localStorage.getItem(meKey) ?? "");
  const [status, setStatus] = useState<CheckinStatus>("ok");
  const [cp, setCp] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const who = members.find((m) => m.id === me) ?? members[0];

  useEffect(() => {
    if (!open || !who) return;
    setCp(nextCheckpoint(who.id, checkpoints, checkins)?.id ?? "");
    setStatus("ok");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, who?.id]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!who) return;
    setBusy(true);
    localStorage.setItem(meKey, who.id);
    const pos = await getPosition();
    await put("checkins", newId(), {
      member: who.id,
      checkpoint: cp,
      status,
      note: note.trim(),
      at: Date.now(),
      ...(pos ?? {}),
    });
    const place = checkpoints.find((c) => c.id === cp)?.name;
    toast(
      status === "help"
        ? "Help request saved. It goes out with the first signal any phone finds."
        : `${who.name} checked in${place ? ` at ${place}` : ""}${pos ? "" : " (no GPS fix)"}`,
      status === "help" ? "error" : "happy",
    );
    setBusy(false);
    setNote("");
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title="Check in">
      <form onSubmit={save}>
        <div className="al-field">
          <span>Who are you?</span>
        </div>
        <div className="who" role="group" aria-label="Who are you">
          {members.map((m) => (
            <button key={m.id} type="button" aria-pressed={who?.id === m.id} onClick={() => setMe(m.id)}>
              <i style={{ background: m.color }}>{m.name.slice(0, 1)}</i>
              {m.name}
            </button>
          ))}
        </div>
        <div className="status-pick" role="group" aria-label="Status">
          {(
            [
              ["ok", "I'm OK", "✓"],
              ["help", "Need help", "!"],
              ["turned-back", "Turned back", "↩"],
            ] as const
          ).map(([v, label, icon]) => (
            <motion.button key={v} type="button" className={v} aria-pressed={status === v} onClick={() => setStatus(v)} whileTap={{ scale: 0.94 }}>
              <span>{icon}</span>
              {label}
            </motion.button>
          ))}
        </div>
        <label className="al-field">
          <span>Where</span>
          <select className="al-input" value={cp} onChange={(e) => setCp(e.target.value)}>
            <option value="">Not at a checkpoint (just a ping)</option>
            {checkpoints.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · ETA {clock(c.eta)}
              </option>
            ))}
          </select>
        </label>
        <label className="al-field">
          <span>Note (optional)</span>
          <input className="al-input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Knee sore, going slow" />
        </label>
        <button className={`al-btn al-btn--block ${status === "help" ? "al-btn--danger" : "al-btn--primary"}`} disabled={busy}>
          {busy ? "Getting a GPS fix…" : status === "help" ? "Send help request" : "Check in"}
        </button>
        <p className="al-sub" style={{ textAlign: "center", whiteSpace: "normal" }}>
          GPS works without a signal. Your check-in is saved now and spreads when any phone in the party finds one.
        </p>
      </form>
    </Sheet>
  );
}

/* ---------------- map (Requirement 3) ---------------- */
// motion 11's SVG typings reject pathLength in variants although it animates it correctly.
const DRAW = { hidden: { pathLength: 0, opacity: 0 }, shown: { pathLength: 1, opacity: 1 } } as unknown as Variants;
const W = 360;
const H = 440;

function contours(seed: number) {
  const out: string[] = [];
  for (let k = 0; k < 9; k++) {
    const cx = W * (0.45 + 0.1 * Math.sin(seed + k)), cy = H * (0.5 + 0.08 * Math.cos(seed * 2 + k));
    const r = 26 + k * 30;
    let d = "";
    for (let i = 0; i <= 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      const rr = r * (1 + 0.14 * Math.sin(3 * a + k * 0.9 + seed) + 0.07 * Math.sin(7 * a + k * 1.7));
      d += `${i ? "L" : "M"}${(cx + rr * Math.cos(a)).toFixed(1)} ${(cy + rr * 0.8 * Math.sin(a)).toFixed(1)}`;
    }
    out.push(d + "Z");
  }
  return out;
}

function MapScreen() {
  const { members, checkpoints, checkins } = useTrip();
  const now = useNow();
  const [focus, setFocus] = useState<string | null>(null);
  const located = checkins.filter((c) => typeof c.lat === "number" && typeof c.lng === "number");
  const cpLoc = checkpoints.filter((c) => typeof c.lat === "number" && typeof c.lng === "number");
  const pts = [...located, ...cpLoc].map((p) => ({ lat: p.lat!, lng: p.lng! }));
  const proj = useMemo(() => (pts.length ? project(pts, W, H, 40) : null), [JSON.stringify(pts)]); // eslint-disable-line react-hooks/exhaustive-deps
  const lines = useMemo(() => contours(3.1), []);

  if (!proj)
    return (
      <EmptyState title="The map is still dark" mood="sleepy">
        Positions appear here as people check in with GPS, no map download or signal needed.
      </EmptyState>
    );

  const route = cpLoc.map((c, i) => `${i ? "L" : "M"}${proj(c as { lat: number; lng: number }).x} ${proj(c as { lat: number; lng: number }).y}`).join(" ");

  return (
    <>
      <div className="map-card">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Field map of the party's check-ins">
          <defs>
            <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="3" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          {lines.map((d, i) => (
            <motion.path
              key={i}
              d={d}
              fill="none"
              stroke="var(--line)"
              strokeWidth={i % 3 === 0 ? 1.4 : 0.8}
              variants={DRAW}
              initial="hidden"
              animate="shown"
              transition={{ duration: 1.4, delay: i * 0.05 }}
            />
          ))}
          <motion.path
            d={route}
            fill="none"
            stroke="var(--accent-2)"
            strokeWidth="2"
            strokeDasharray="2 7"
            strokeLinecap="round"
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.75, strokeDashoffset: [0, -36] }}
            transition={{ opacity: { duration: 0.8, delay: 0.4 }, strokeDashoffset: { duration: 2.4, repeat: Infinity, ease: "linear" } }}
          />
          {cpLoc.map((c, i) => {
            const p = proj(c as { lat: number; lng: number });
            const passed = c.eta < now;
            return (
              <motion.g key={c.id} initial={{ opacity: 0, scale: 0 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.6 + i * 0.12, type: "spring" }} style={{ originX: `${p.x}px`, originY: `${p.y}px` }}>
                <circle cx={p.x} cy={p.y} r="13" fill="var(--accent-2)" opacity="0.18" />
                <motion.path
                  d={`M${p.x} ${p.y - 9} C${p.x + 6} ${p.y - 3} ${p.x + 5} ${p.y + 5} ${p.x} ${p.y + 6} C${p.x - 5} ${p.y + 5} ${p.x - 6} ${p.y - 3} ${p.x} ${p.y - 9} Z`}
                  fill="var(--accent-2)"
                  filter="url(#glow)"
                  animate={{ scaleY: [1, 1.15, 0.95, 1] }}
                  transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.2 }}
                  style={{ originX: `${p.x}px`, originY: `${p.y + 6}px` }}
                />
                <text x={p.x} y={p.y + 22} textAnchor="middle" fontSize="10" fill="var(--muted)" style={{ fontFamily: "var(--font-display)" }}>
                  {c.name}
                  {passed ? "" : ` · ${clock(c.eta)}`}
                </text>
              </motion.g>
            );
          })}
          {members.map((m, mi) => {
            const mine = checkinsOf(m.id, located);
            if (!mine.length) return null;
            const xy = mine.map((c) => proj({ lat: c.lat!, lng: c.lng! }));
            const d = xy.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
            const last = xy[xy.length - 1]!;
            const s = memberState(m.id, checkpoints, checkins, now, GRACE_MS);
            const alarm = s.kind === "overdue" || s.kind === "help";
            const dim = focus && focus !== m.id;
            return (
              <g key={m.id} opacity={dim ? 0.18 : 1} style={{ transition: "opacity .3s" }}>
                <motion.path
                  d={d}
                  fill="none"
                  stroke={m.color}
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  filter="url(#glow)"
                  variants={DRAW}
                  initial="hidden"
                  animate="shown"
                  transition={{ duration: 1.6, delay: 0.9 + mi * 0.3, ease: "easeInOut" }}
                />
                {xy.slice(0, -1).map((p, i) => (
                  <circle key={i} cx={p.x} cy={p.y} r="3" fill={m.color} opacity="0.8" />
                ))}
                {alarm && (
                  <motion.circle
                    cx={last.x}
                    cy={last.y}
                    r="12"
                    fill="none"
                    stroke="var(--danger)"
                    strokeWidth="3"
                    animate={{ r: [12, 28], opacity: [1, 0] }}
                    transition={{ duration: 1.3, repeat: Infinity }}
                  />
                )}
                <motion.g initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 2.4 + mi * 0.3, type: "spring" }} style={{ originX: `${last.x}px`, originY: `${last.y}px` }}>
                  <circle cx={last.x} cy={last.y} r="11" fill={m.color} stroke={alarm ? "var(--danger)" : "var(--bg)"} strokeWidth="2.5" />
                  <text x={last.x} y={last.y + 4} textAnchor="middle" fontSize="11" fontWeight="800" fill="#0a0f14">
                    {m.name.slice(0, 1)}
                  </text>
                </motion.g>
              </g>
            );
          })}
        </svg>
      </div>
      <div className="legend" role="group" aria-label="Highlight a person">
        {members.map((m) => (
          <button key={m.id} aria-pressed={focus === m.id} onClick={() => setFocus(focus === m.id ? null : m.id)}>
            <i style={{ background: m.color }} />
            {m.name}
          </button>
        ))}
      </div>
    </>
  );
}

/* ---------------- plan (Requirement 1) ---------------- */
const toLocalInput = (t: number) => {
  const d = new Date(t - new Date(t).getTimezoneOffset() * 60_000);
  return d.toISOString().slice(0, 16);
};

function PlanScreen() {
  const { members, checkpoints, tripName } = useTrip();
  const { put, remove } = useMutate();
  const toast = useToast();
  const [name, setName] = useState(tripName ?? "");
  const [who, setWho] = useState("");
  const [color, setColor] = useState(COLORS[members.length % COLORS.length]!);
  const [cpName, setCpName] = useState("");
  const [cpEta, setCpEta] = useState(toLocalInput(Date.now() + 2 * 3600_000));
  const [sharing, setSharing] = useState(false);

  return (
    <div className="al-split">
      <div className="al-aside">
        <form
          className="al-card"
          onSubmit={async (e) => {
            e.preventDefault();
            await put("settings", "trip", { name: name.trim() || "My trip" });
            toast("Trip named");
          }}
        >
          <label className="al-field">
            <span>Trip name</span>
            <input className="al-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Blackwood Ridge Loop" />
          </label>
          <button className="al-btn al-btn--block">Save name</button>
        </form>
        <div className="al-card" style={{ marginTop: 12, display: "grid", gap: 10 }}>
          <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
            <Mascot mood="idle" size={52} followPointer={false} />
            <div className="al-sub" style={{ whiteSpace: "normal" }}>
              Give the link to someone at home. Their phone shows the same party, the same map and the same alarms, as soon
              as any of you finds a signal.
            </div>
          </div>
          <button className="al-btn al-btn--primary al-btn--block" onClick={() => setSharing(true)}>
            Share with emergency contact
          </button>
        </div>
        <ShareSpace open={sharing} onClose={() => setSharing(false)} />
      </div>

      <div>
        <h2 className="al-h2" style={{ marginTop: 4 }}>
          The party
        </h2>
        <StaggerList>
          {members.map((m) => (
            <div key={m.id} className="cp-row" style={{ gridTemplateColumns: "34px 1fr auto" }}>
              <span className="dot-avatar" style={{ background: m.color, width: 34, height: 34, fontSize: 14 }}>
                {m.name.slice(0, 1)}
              </span>
              <span className="al-title">{m.name}</span>
              <button className="al-iconbtn" aria-label={`Remove ${m.name}`} onClick={() => remove("members", m.id)}>
                ×
              </button>
            </div>
          ))}
        </StaggerList>
        <form
          style={{ marginTop: 10 }}
          onSubmit={async (e) => {
            e.preventDefault();
            if (!who.trim()) return;
            await put("members", newId(), { name: who.trim(), color });
            setWho("");
            setColor(COLORS[(members.length + 1) % COLORS.length]!);
          }}
        >
          <div className="swatches" role="group" aria-label="Colour">
            {COLORS.map((c) => (
              <button key={c} type="button" aria-label={c} aria-pressed={color === c} style={{ background: c }} onClick={() => setColor(c)} />
            ))}
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            <input className="al-input" value={who} onChange={(e) => setWho(e.target.value)} placeholder="Add a person" aria-label="Person's name" />
            <button className="al-btn al-btn--primary" style={{ flex: "none" }}>
              Add
            </button>
          </div>
        </form>

        <h2 className="al-h2">Checkpoints</h2>
        <StaggerList>
          {checkpoints.map((c, i) => (
            <div key={c.id} className="cp-row">
              <span className="cp-num">{i + 1}</span>
              <span className="al-grow">
                <span className="al-title">{c.name}</span>
                <span className="al-sub">
                  ETA {new Date(c.eta).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" })}
                  {typeof c.lat === "number" ? " · pinned" : ""}
                </span>
              </span>
              <button className="al-iconbtn" aria-label={`Remove ${c.name}`} onClick={() => remove("checkpoints", c.id)}>
                ×
              </button>
            </div>
          ))}
        </StaggerList>
        <form
          className="al-card"
          style={{ marginTop: 10 }}
          onSubmit={async (e) => {
            e.preventDefault();
            if (!cpName.trim()) return;
            const pos = await getPosition();
            await put("checkpoints", newId(), { name: cpName.trim(), eta: new Date(cpEta).getTime(), ...(pos ?? {}) });
            setCpName("");
            toast("Checkpoint added");
          }}
        >
          <label className="al-field">
            <span>Checkpoint</span>
            <input className="al-input" value={cpName} onChange={(e) => setCpName(e.target.value)} placeholder="Ridge Hut" />
          </label>
          <label className="al-field">
            <span>Expected arrival</span>
            <input className="al-input" type="datetime-local" value={cpEta} onChange={(e) => setCpEta(e.target.value)} />
          </label>
          <button className="al-btn al-btn--block">Add checkpoint</button>
        </form>
      </div>
    </div>
  );
}

export { AnimatePresence };
