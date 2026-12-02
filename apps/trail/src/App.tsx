import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bat,
  Brewing,
  Candle,
  Cauldron,
  DecorLayer,
  EmptyState,
  EyesInTheDark,
  Fab,
  GhostModeBanner,
  Lantern,
  Mascot,
  PageTransition,
  PhotoCapture,
  PhotoThumb,
  Pumpkin,
  ScareAlarm,
  ScareTransitions,
  ShareSpace,
  Sheet,
  SoundToggle,
  SpaceSwitcher,
  StaggerList,
  SyncPill,
  TabBar,
  ThemeToggle,
  Tombstone,
  Tour,
  type TourStep,
  usePractice,
  navigate,
  newId,
  play,
  useAfterlife,
  useCollection,
  useDoc,
  useMutate,
  useRoute,
  useSpaces,
  useTheme,
  useToast,
  type Json,
} from "@afterlife/kit";
import { TimePanel, WeatherPanel, useConditions } from "./Conditions";
import { kmText, metres, minsText, readTerrain, type Terrain } from "./elevation";
import { FriendsSheet } from "./Friends";
import { keyMatchesId, sign, verify, type Identity, type PublicProfile } from "./identity";
import { GRACE_MS, checkinsOf, memberState, nextCheckpoint, orderCheckpoints, type Checkin, type CheckinStatus, type Checkpoint, type MemberState } from "./logic";
import { MapView, circle, type MapPerson, type MapRing } from "./MapView";
import { consumeFriendParam, makeMe, publicOf, useFriends, useMe } from "./people";
import { LegSparkline, TrailProfile } from "./Profile";
import { loadSample } from "./sample";
import { FLAT_KMH, graceFor, searchRadiusKm } from "./terrain";
import { centroid, downloadArea, type LngLat } from "./tiles";

/* ---------------- data ---------------- */
type MemberDoc = { name: string; color: string; publicKey: Json };
type Member = MemberDoc & { id: string };
type Ping = { lat: number; lng: number; at: number; sig: string };
const COLORS = ["#ff7ab6", "#7cc8ff", "#8ef0a7", "#ffb547", "#c9a7ff", "#ff8a5c"];
const LIVE_MS = 3 * 60_000;

/** Verify signatures once per (id, sig) and remember the answer. */
const verdicts = new Map<string, boolean>();
function useVerified(checkins: Checkin[], members: Member[]) {
  const [, bump] = useState(0);
  const keys = useMemo(() => new Map(members.map((m) => [m.id, m.publicKey as unknown as JsonWebKey])), [members]);
  useEffect(() => {
    let alive = true;
    (async () => {
      let changed = false;
      for (const c of checkins) {
        const k = `${c.id}:${c.sig ?? ""}:${c.member}`;
        if (verdicts.has(k)) continue;
        const pub = keys.get(c.member);
        if (!pub) continue;
        const { id: _id, sig, ...content } = c;
        verdicts.set(k, !!sig && (await keyMatchesId(c.member, pub)) && (await verify(pub, content, sig)));
        changed = true;
      }
      if (alive && changed) bump((n) => n + 1);
    })();
    return () => {
      alive = false;
    };
  }, [checkins, keys]);
  const ok = checkins.filter((c) => verdicts.get(`${c.id}:${c.sig ?? ""}:${c.member}`) === true);
  const rejected = checkins.filter((c) => verdicts.get(`${c.id}:${c.sig ?? ""}:${c.member}`) === false).length;
  return { ok, rejected };
}

/** Live-location pings are signed like check-ins; show only the ones whose signature belongs to the member (5.4, 9.1). */
function useVerifiedPings(pings: (Ping & { id: string })[], members: Member[]) {
  const [, bump] = useState(0);
  const keys = useMemo(() => new Map(members.map((m) => [m.id, m.publicKey as unknown as JsonWebKey])), [members]);
  const content = (p: Ping & { id: string }) => ({ member: p.id, checkpoint: "live", status: "ok" as const, note: "", at: p.at, lat: p.lat, lng: p.lng });
  useEffect(() => {
    let alive = true;
    (async () => {
      let changed = false;
      for (const p of pings) {
        const k = `ping:${p.id}:${p.at}:${p.sig}`;
        if (verdicts.has(k)) continue;
        const pub = keys.get(p.id);
        if (!pub) continue;
        verdicts.set(k, !!p.sig && (await keyMatchesId(p.id, pub)) && (await verify(pub, content(p), p.sig)));
        changed = true;
      }
      if (alive && changed) bump((n) => n + 1);
    })();
    return () => {
      alive = false;
    };
  }, [pings, keys]);
  return pings.filter((p) => verdicts.get(`ping:${p.id}:${p.at}:${p.sig}`) === true);
}

function useTrip() {
  const members = useCollection<MemberDoc>("members") as unknown as Member[];
  const rawCps = useCollection<{ name: string; eta: number; lat?: number; lng?: number; ele?: number; leg?: Json }>("checkpoints");
  const rawCheckins = useCollection<Record<string, Json>>("checkins") as unknown as Checkin[];
  const trip = useDoc<{ name: string; area?: Json }>("settings", "trip");
  const rawPings = useCollection<Ping>("pings") as unknown as (Ping & { id: string })[];
  const checkpoints = useMemo(() => orderCheckpoints(rawCps as unknown as Checkpoint[]), [rawCps]);
  const { ok: checkins, rejected } = useVerified(rawCheckins, members);
  const pings = useVerifiedPings(rawPings, members);
  const area = (trip?.area as unknown as LngLat[] | undefined) ?? null;
  return { members, checkpoints, checkins, rejected, pings, area, tripName: trip?.name };
}

/** Requirement 9.1: a member's latest signed position, from a verified check-in or a verified live ping. */
function lastFix(id: string, checkins: Checkin[], pings: (Ping & { id: string })[]): { at: LngLat; t: number } | null {
  const ci = checkinsOf(id, checkins)
    .filter((c) => typeof c.lat === "number" && typeof c.lng === "number")
    .at(-1);
  const p = pings.find((x) => x.id === id);
  const a = ci ? { at: [ci.lng!, ci.lat!] as LngLat, t: ci.at } : null;
  const b = p ? { at: [p.lng, p.lat] as LngLat, t: p.at } : null;
  if (a && b) return b.t > a.t ? b : a;
  return a ?? b;
}

/** Requirement 9.2–9.3: the ring for someone who is overdue or needs help. */
function ringFor(m: Member, checkins: Checkin[], pings: (Ping & { id: string })[], now: number): MapRing | null {
  const fix = lastFix(m.id, checkins, pings);
  if (!fix) return null;
  return { id: m.id, name: m.name, center: fix.at, km: searchRadiusKm(now - fix.t), perMin: (FLAT_KMH * 1000) / 60 };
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

/* ---------------- icons ---------------- */

/* ---------------- guided tour (practice-tour spec, requirement 4) ---------------- */
const TRAIL_TOUR: TourStep[] = [
  {
    id: "s1",
    title: "This is a practice trip",
    body: "Real terrain on Mount Rainier, made-up hikers. Take the one-minute tour, or skip it and explore.",
    before: () => navigate("/"),
  },
  {
    id: "s2",
    target: ".status-card",
    title: "Maya missed her campfire",
    body: "Each leg gets a grace window that fits its climb. Miss it, and every phone that has synced sounds the alarm, even the one at home.",
  },
  {
    id: "s3",
    target: ".map-card",
    title: "Her search ring",
    before: () => navigate("/map"),
    body: "How far Maya could have walked since her last signed check-in. It grows about 77 m a minute.",
  },
  {
    id: "s4",
    target: ".maplibregl-ctrl-compass",
    title: "Tilt the mountain",
    body: "Drag the compass to tilt and turn the map.",
  },
  {
    id: "s5",
    target: ".pf-toggle",
    title: "The trail profile",
    body: "Flip it to 3D and drag it. Every hiker stands where they were last seen.",
  },
  {
    id: "s6",
    target: ".plan-map",
    title: "Plan your own trip",
    body: "Draw the area and lock it, so the map works offline. Then drop campfires: each one reads the real elevation and sets a fair arrival time.",
    before: () => navigate("/plan"),
  },
  {
    id: "s7",
    target: ".al-fab",
    title: "Check in, even with zero bars",
    body: "Your phone signs every check-in with its own key, so nobody can fake yours. It syncs as soon as any phone finds a signal.",
  },
  {
    id: "s8",
    target: "[data-tour=spaces]",
    title: "Your trips live here",
    body: "Start a new trip, delete one, or import a fresh practice trip whenever you like.",
    before: () => navigate("/"),
  },
];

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

/* ---------------- onboarding: who is this phone? ---------------- */
function Onboarding() {
  const [name, setName] = useState("");
  const [color, setColor] = useState(COLORS[Math.floor(Math.random() * COLORS.length)]!);
  const [busy, setBusy] = useState(false);
  return (
    <div className="onboard">
      <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 120, damping: 14 }}>
        <Bat mood="happy" size={130} />
      </motion.div>
      <h1 className="al-brand" style={{ fontSize: 40, flex: "none" }}>
        Ghost Trail
      </h1>
      <p className="al-sub" style={{ whiteSpace: "normal", maxWidth: 340, textAlign: "center" }}>
        This phone gets its own secret key. Only this phone can ever check in as you, so nobody can fake your status.
      </p>
      <form
        className="al-card"
        style={{ width: "min(380px, 100%)" }}
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim()) return;
          setBusy(true);
          await makeMe(name, color);
          play("organ");
        }}
      >
        <label className="al-field">
          <span>What should your party call you?</span>
          <input className="al-input" value={name} onChange={(e) => setName(e.target.value)} autoFocus required placeholder="Maya" />
        </label>
        <div className="swatches" role="group" aria-label="Your colour">
          {COLORS.map((c) => (
            <button key={c} type="button" aria-label={c} aria-pressed={color === c} style={{ background: c }} onClick={() => setColor(c)} />
          ))}
        </div>
        <button className="al-btn al-btn--primary al-btn--block">Forge my key</button>
      </form>
      <Brewing open={busy} label="Forging your key…" />
    </div>
  );
}

/* ---------------- app ---------------- */
export function App() {
  const me = useMe();
  const toast = useToast();
  useEffect(() => {
    const f = consumeFriendParam();
    if (f) setTimeout(() => toast(`${f.name} added to your friends`, "happy"), 800);
  }, [toast]);
  if (!me) return <Onboarding />;
  return <Shell me={me} />;
}

function Shell({ me }: { me: Identity }) {
  const route = useRoute();
  const tab = route.segments[0] === "map" ? "map" : route.segments[0] === "plan" ? "plan" : "party";
  const { tripName, members, checkpoints } = useTrip();
  const { current, spaces, rename } = useSpaces();
  const [checkingIn, setCheckingIn] = useState(false);
  const [touring, setTouring] = useState(false);
  const toast = useToast();
  const practice = usePractice({
    name: "Blackwood Ridge Loop",
    hasData: members.length > 0 || checkpoints.length > 0,
    load: (put) => loadSample(put, me),
    onFresh: (how) => (how === "open" ? setTouring(true) : toast("A fresh practice trip is ready", "happy")),
  });
  const isMember = members.some((m) => m.id === me.id);
  useLiveLocation(me, isMember);

  useEffect(() => {
    const local = spaces.find((s) => s.id === current);
    if (local && tripName && local.name !== tripName) rename(current, tripName);
  }, [tripName, current, spaces, rename]);

  return (
    <div className="al-shell">
      <DecorLayer preset="trail" />
      <header className="al-topbar">
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 className="al-brand">Ghost Trail</h1>
          <SpaceSwitcher noun="trip" label={tripName} badges={practice.badges} actions={[
            { label: "Import practice trip", icon: "✨", onClick: practice.importPractice },
            { label: "Take the tour", icon: "🦇", onClick: () => setTouring(true) },
          ]} />
        </div>
        <Brewing open={practice.loading} label="Summoning a practice party…" />
        <div className="al-topbar-actions">
          <span className="al-hide-mobile">
            <ThemeToggle />
          </span>
          <SoundToggle />
          <SyncPill />
        </div>
      </header>
      <GhostModeBanner />
      <ScareTransitions route={route} character={["bats", "lightning", "eyes", "fog", "spiders"]} />
      <PageTransition route={route}>{tab === "map" ? <MapScreen me={me} /> : tab === "plan" ? <PlanScreen me={me} /> : <PartyScreen me={me} onPractice={practice.importPractice} />}</PageTransition>
      <Tour open={touring} steps={TRAIL_TOUR} onClose={() => { setTouring(false); navigate("/"); }} />
      {isMember && <Fab onClick={() => setCheckingIn(true)}>✓ Check in</Fab>}
      <CheckinSheet me={me} open={checkingIn} onClose={() => setCheckingIn(false)} />
      {!touring && <Alarms />}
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

/* ---------------- live location (Requirement 6.4) ---------------- */
const liveKey = (space: string) => `trail:live:${space}`;
function useLiveLocation(me: Identity, isMember: boolean) {
  const { space } = useAfterlife();
  const { put } = useMutate();
  const [on] = useLiveSetting(space);
  const last = useRef(0);
  useEffect(() => {
    if (!on || !isMember || !("geolocation" in navigator)) return;
    const id = navigator.geolocation.watchPosition(
      async (p) => {
        if (Date.now() - last.current < 45_000) return;
        last.current = Date.now();
        const content = { member: me.id, checkpoint: "live", status: "ok" as const, note: "", at: Date.now(), lat: p.coords.latitude, lng: p.coords.longitude };
        await put("pings", me.id, { lat: content.lat, lng: content.lng, at: content.at, sig: await sign(me, content) });
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 30_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [on, isMember, me, put]);
}
function useLiveSetting(space: string): [boolean, (v: boolean) => void] {
  const [on, setOn] = useState(() => localStorage.getItem(liveKey(space)) === "1");
  return [
    on,
    (v) => {
      localStorage.setItem(liveKey(space), v ? "1" : "0");
      setOn(v);
    },
  ];
}

/* ---------------- party ---------------- */
/** Requirement 8.4: when they are due, and how much grace the leg gives them. */
function stateLabel(s: MemberState): string {
  switch (s.kind) {
    case "overdue":
      return `${mins(s.lateBy)} past due · ${s.next.name} · grace was ${mins(s.grace)}`;
    case "help":
      return "Needs help";
    case "safe-out":
      return "Turned back safely";
    case "finished":
      return "Made it";
    default:
      return s.next ? `Due at ${s.next.name} ${clock(s.due ?? s.next.eta)} · grace ${mins(s.grace ?? GRACE_MS)}` : "On track";
  }
}
const rank = (s: MemberState) => ({ help: 0, overdue: 1, "on-track": 2, "safe-out": 3, finished: 4 })[s.kind];

function CheckinPhoto({ id }: { id: string }) {
  const p = useDoc<{ data: string }>("photos", id);
  return p?.data ? <PhotoThumb src={p.data} size={42} /> : null;
}

function PartyScreen({ me, onPractice }: { me: Identity; onPractice: () => void }) {
  const { members, checkpoints, checkins, rejected } = useTrip();
  const { space } = useAfterlife();
  const { put } = useMutate();
  const toast = useToast();
  const now = useNow();
  const [live, setLive] = useLiveSetting(space);
  const isMember = members.some((m) => m.id === me.id);
  const states = members.map((m) => ({ m, s: memberState(m.id, checkpoints, checkins, now, GRACE_MS) }));
  const danger = states.filter((x) => x.s.kind === "overdue" || x.s.kind === "help");

  if (members.length === 0)
    return (
      <EmptyState title="No one on the trail yet">
        Plan the trip before you lose signal: draw the area, add checkpoints and friends in Plan.
        <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap", marginTop: 14 }}>
          <button className="al-btn al-btn--primary" onClick={onPractice}>Import practice trip</button>
          <button className="al-btn" onClick={() => navigate("/plan")}>
            Plan a trip
          </button>
        </div>
      </EmptyState>
    );

  return (
    <div className="al-split">
      <div className="al-aside">
        <motion.section className={`status-card ${danger.length ? "alert" : ""}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} key={danger.length ? "alert" : "ok"}>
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
              {danger.length === 0 ? `${members.length} on the trail. Check-ins spread whenever any phone finds a signal.` : danger.map((d) => `${d.m.name}: ${stateLabel(d.s)}`).join(" · ")}
            </div>
          </div>
        </motion.section>
        {!isMember ? (
          <motion.button
            className="al-btn al-btn--primary al-btn--block"
            whileTap={{ scale: 0.96 }}
            onClick={async () => {
              const p = publicOf(me);
              await put("members", me.id, { name: p.name, color: p.color, publicKey: p.publicKey as unknown as Json });
              play("chime");
              toast("You joined the trip", "happy");
            }}
          >
            Join this trip as {me.name}
          </motion.button>
        ) : (
          <label className="al-card live-toggle">
            <span>
              <b>Share live location</b>
              <span className="al-sub" style={{ display: "block", whiteSpace: "normal" }}>
                Your position goes out every minute while the app is open, signed by your key.
              </span>
            </span>
            <input
              type="checkbox"
              checked={live}
              onChange={(e) => {
                setLive(e.target.checked);
                play(e.target.checked ? "chime" : "pop");
              }}
            />
            <motion.i className="switch" animate={{ background: live ? "var(--good)" : "var(--surface-2)" }}>
              <motion.b animate={{ x: live ? 22 : 0 }} transition={{ type: "spring", stiffness: 500, damping: 30 }} />
            </motion.i>
          </label>
        )}
        {rejected > 0 && (
          <div className="al-card al-sub" style={{ marginTop: 10, whiteSpace: "normal", borderColor: "var(--danger)" }}>
            🛡 Ignored {rejected} check-in{rejected === 1 ? "" : "s"} with an invalid signature.
          </div>
        )}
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
                    <motion.span style={{ position: "absolute", inset: -4, borderRadius: "50%", border: "3px solid var(--danger)" }} animate={{ scale: [1, 1.35], opacity: [0.9, 0] }} transition={{ duration: 1.2, repeat: Infinity }} />
                  )}
                </span>
                <span className="al-grow">
                  <span className="al-title">
                    {m.name}
                    {m.id === me.id ? " (you)" : ""}
                  </span>
                  <span className="al-sub">{last ? `Checked in ${ago(last.at, now)}${last.note ? ` · “${last.note}”` : ""}` : "No check-ins yet"}</span>
                  <span className="progress-dots" aria-label={`${reached.size} of ${checkpoints.length} checkpoints`}>
                    {checkpoints.map((c) => (
                      <motion.span key={c.id} initial={false} animate={{ background: reached.has(c.id) ? m.color : "var(--line)" }} title={c.name} />
                    ))}
                  </span>
                  <span className={`chip ${s.kind}`} style={{ display: "inline-block", marginTop: 8 }}>
                    {stateLabel(s)}
                  </span>
                  {(s.kind === "on-track" || s.kind === "overdue") && s.next?.leg && (
                    <span className="terrain-note">
                      ⛰ {checkpoints.find((c) => c.id === s.next!.leg!.from)?.name ?? "Last campfire"} → {s.next.name}:{" "}
                      {s.next.leg.up >= s.next.leg.down ? `↑${Math.round(s.next.leg.up)} m` : `↓${Math.round(s.next.leg.down)} m`}, {minsText(s.next.leg.mins)} at a hiker's pace
                    </span>
                  )}
                </span>
                {last?.photo && <CheckinPhoto id={last.photo} />}
              </div>
            );
          })}
      </StaggerList>
    </div>
  );
}

/* ---------------- alarms (Requirement 4.7) ---------------- */
function Alarms() {
  const { members, checkpoints, checkins, pings } = useTrip();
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
    localStorage.setItem(key, JSON.stringify(all));
  };
  const lastOf = (id: string) => {
    const mine = checkinsOf(id, checkins);
    const l = mine[mine.length - 1];
    return l ? `${ago(l.at, now)}${l.note ? `: “${l.note}”` : ""}` : "never";
  };
  const ring = next ? ringFor(next.m, checkins, pings, now) : null;
  return (
    <ScareAlarm
      open={!!next}
      title={next ? (next.s.kind === "help" ? `${next.m.name} needs help` : `${next.m.name} missed ${next.s.next.name}`) : ""}
      action="I'm on it"
      onDismiss={dismiss}
      secondary={ring && next ? { label: `👻 Show ${next.m.name}'s search ring`, onClick: () => navigate(`/map/ring/${next.m.id}`) } : undefined}
    >
      {next?.s.kind === "overdue" && (
        <>
          Due at {next.s.next.name} by {clock(next.s.due)}
          {next.s.next.leg ? ` (terrain-aware: ↑${Math.round(next.s.next.leg.up)} m)` : ""}, now {mins(next.s.lateBy)} late: past the {mins(next.s.grace)} grace window.
          <br />
          Last seen {lastOf(next.m.id)}
        </>
      )}
      {next?.s.kind === "help" && (
        <>
          Sent {ago(next.s.at.at, now)}
          {next.s.at.note ? `: “${next.s.at.note}”` : ""}
        </>
      )}
      {ring && (
        <div className="alarm-ring">
          Search ring: <b>{kmText(ring.km)}</b> around the last signed position, growing {Math.round(ring.perMin)} m a minute.
        </div>
      )}
    </ScareAlarm>
  );
}

/* ---------------- check-in: always as yourself (Requirement 2 + 5) ---------------- */
function CheckinSheet({ me, open, onClose }: { me: Identity; open: boolean; onClose: () => void }) {
  const { checkpoints, checkins } = useTrip();
  const { put } = useMutate();
  const toast = useToast();
  const [status, setStatus] = useState<CheckinStatus>("ok");
  const [cp, setCp] = useState("");
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCp(nextCheckpoint(me.id, checkpoints, checkins)?.id ?? "");
    setStatus("ok");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const pos = await getPosition();
    let photoId: string | undefined;
    if (photo) {
      photoId = newId();
      await put("photos", photoId, { data: photo });
    }
    const content: Omit<Checkin, "id" | "sig"> = { member: me.id, checkpoint: cp, status, note: note.trim(), at: Date.now(), ...(pos ?? {}), ...(photoId ? { photo: photoId } : {}) };
    const sig = await sign(me, content);
    await put("checkins", newId(), { ...content, sig } as unknown as Record<string, Json>);
    const place = checkpoints.find((c) => c.id === cp)?.name;
    play(status === "help" ? "organ" : "chime");
    toast(status === "help" ? "Help request signed and saved. It goes out with the first signal." : `Checked in${place ? ` at ${place}` : ""}${pos ? "" : " (no GPS fix)"}`, status === "help" ? "error" : "happy");
    setBusy(false);
    setNote("");
    setPhoto(null);
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title={`Check in as ${me.name}`}>
      <form onSubmit={save}>
        <div className="me-badge">
          <span className="dot-avatar" style={{ background: me.color, width: 34, height: 34 }}>
            {me.name.slice(0, 1)}
          </span>
          <span className="al-sub">Signed with this phone's key. No one else can check in as you.</span>
        </div>
        <div className="status-pick" role="group" aria-label="Status">
          {(
            [
              ["ok", "I'm OK", "✓"],
              ["help", "Need help", "!"],
              ["turned-back", "Turned back", "↩"],
            ] as const
          ).map(([v, label, icon]) => (
            <motion.button key={v} type="button" className={v} aria-pressed={status === v} onClick={() => { setStatus(v); play(v === "help" ? "heartbeat" : "tick"); }} whileTap={{ scale: 0.94 }}>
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
        <PhotoCapture value={photo} onChange={setPhoto} label="Add a photo of where you are" />
        <button className={`al-btn al-btn--block ${status === "help" ? "al-btn--danger" : "al-btn--primary"}`} disabled={busy}>
          {busy ? "Getting a GPS fix…" : status === "help" ? "Send help request" : "Check in"}
        </button>
      </form>
    </Sheet>
  );
}

/* ---------------- map (Requirement 3 + 6) ---------------- */
function usePeople(now: number): MapPerson[] {
  const { members, checkpoints, checkins, pings } = useTrip();
  const pingFor = new Map(pings.map((p) => [p.id, p]));
  return members.map((m) => {
    const trail = checkinsOf(m.id, checkins)
      .filter((c) => typeof c.lat === "number")
      .map((c) => [c.lng!, c.lat!] as LngLat);
    const ping = pingFor.get(m.id);
    const live = !!ping && now - ping.at < LIVE_MS;
    if (ping && (trail.length === 0 || ping.at > (checkinsOf(m.id, checkins).at(-1)?.at ?? 0))) trail.push([ping.lng, ping.lat]);
    const s = memberState(m.id, checkpoints, checkins, now, GRACE_MS);
    return { id: m.id, name: m.name, color: m.color, trail, at: trail.at(-1) ?? null, live, alarm: s.kind === "overdue" || s.kind === "help" };
  });
}

function MapSideDecor({ side, children }: { side: "left" | "right"; children?: React.ReactNode }) {
  return side === "left" ? (
    <div className="map-side" aria-hidden={false}>
      {children}
      <Lantern style={{ right: 20, top: 250 }} length={50} color="#9fd8ff" />
      <EyesInTheDark style={{ left: 90, top: 400 }} />
      <Tombstone style={{ left: 10, bottom: 70 }} size={74} />
      <Tombstone style={{ left: 96, bottom: 64 }} size={56} label="404" />
      <Candle style={{ left: 150, bottom: 66 }} height={46} />
    </div>
  ) : (
    <div className="map-side">
      {children}
      <Lantern style={{ left: 110, top: 330 }} length={40} />
      <EyesInTheDark style={{ left: 30, top: 440 }} />
      <Pumpkin style={{ left: 20, bottom: 70 }} size={84} />
      <Candle style={{ left: 120, bottom: 66 }} height={60} />
      <Candle style={{ left: 150, bottom: 66 }} height={38} />
    </div>
  );
}

function MapScreen({ me }: { me: Identity }) {
  const { checkpoints, area, members, checkins, pings } = useTrip();
  const { theme } = useTheme();
  const { space } = useAfterlife();
  const route = useRoute();
  const now = useNow(5_000);
  const people = usePeople(now);
  const firstCp = checkpoints.find((c) => typeof c.lat === "number");
  const center: LngLat | null = area && area.length > 2 ? centroid(area) : firstCp ? [firstCp.lng!, firstCp.lat!] : people.find((p) => p.at)?.at ?? null;
  const { fc, now: tick } = useConditions(space, center);
  const [focus, setFocus] = useState<string | null>(null);
  const cps = checkpoints
    .filter((c) => typeof c.lat === "number")
    .map((c) => ({ id: c.id, name: c.name, at: [c.lng!, c.lat!] as LngLat, label: `${typeof c.ele === "number" ? `⛰ ${metres(c.ele)} · ` : ""}${c.eta > now ? `ETA ${clock(c.eta)}` : "passed"}` }));
  const [fly, setFly] = useState<{ at: LngLat; zoom?: number; key: number } | null>(null);
  const [fitTo, setFitTo] = useState<{ points: LngLat[]; key: number } | null>(null);

  /* Requirement 9: a ring for everyone who is overdue or needs help */
  const danger = members.map((m) => ({ m, s: memberState(m.id, checkpoints, checkins, now, GRACE_MS) })).filter((x) => x.s.kind === "overdue" || x.s.kind === "help");
  const rings = danger.map((d) => ringFor(d.m, checkins, pings, now)).filter((r): r is MapRing => !!r);
  const lateAt = danger.flatMap((d) => (d.s.kind === "overdue" ? [d.s.next.id] : []));

  /* the alarm's "Show search ring" lands here: /map/ring/<member> */
  const ringId = route.segments[1] === "ring" ? (route.segments[2] ?? null) : null;
  const target = rings.find((r) => r.id === ringId);
  useEffect(() => {
    if (!ringId || !target) return;
    setFocus(ringId);
    setFitTo({ points: circle(target.center, target.km, 24), key: Date.now() });
    // only when we arrive from the alarm, not on every tick of the growing ring
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ringId, !!target]);

  return (
    <div className="map-layout">
      <MapSideDecor side="left">
        <TimePanel fc={fc} now={tick} />
      </MapSideDecor>
      <div>
        <div className="cond-strip">
          <TimePanel fc={fc} now={tick} />
          <WeatherPanel fc={fc} now={tick} />
        </div>
        <div className="map-card">
          <MapView dark={theme === "dark"} area={area} cropToArea checkpoints={cps} people={people} focus={focus} flyTo={fly} fitTo={fitTo} rings={rings} height="min(64vh, 560px)" />
          {rings.length > 0 && (
            <div className="ring-chips" role="status">
              {rings.map((r) => (
                <motion.button
                  key={r.id}
                  className="ring-chip"
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  onClick={() => {
                    play("whoosh");
                    setFocus(r.id);
                    setFitTo({ points: circle(r.center, r.km, 24), key: Date.now() });
                  }}
                >
                  <b>
                    👻 {r.name}&apos;s search ring · {kmText(r.km)}
                  </b>
                  <small>growing {Math.round(r.perMin)} m a minute from the last signed position</small>
                </motion.button>
              ))}
            </div>
          )}
          {area && checkpoints.length === 0 && (
            <motion.button
              className="al-btn al-btn--primary map-cta"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.8 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => {
                play("whoosh");
                navigate("/plan/cp");
              }}
            >
              🔥 Place campfires
            </motion.button>
          )}
        </div>
        <div className="legend" role="group" aria-label="Highlight a person">
          {people.map((p) => (
            <button
              key={p.id}
              aria-pressed={focus === p.id}
              onClick={() => {
                play("tick");
                setFocus(focus === p.id ? null : p.id);
                if (p.at && focus !== p.id) setFly({ at: p.at, zoom: 15, key: Date.now() });
              }}
            >
              <i style={{ background: p.color }} />
              {p.name}
              {p.id === me.id ? " (you)" : ""}
              {p.live && <span className="live-dot" />}
            </button>
          ))}
        </div>
        <TrailProfile checkpoints={checkpoints} alarmAt={lateAt} people={people} />
      </div>
      <MapSideDecor side="right">
        <WeatherPanel fc={fc} now={tick} />
      </MapSideDecor>
    </div>
  );
}

/* ---------------- plan (Requirement 1 + 5.5 + 6) ---------------- */
const toLocalInput = (t: number) => new Date(t - new Date(t).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

function PlanScreen({ me }: { me: Identity }) {
  const { members, checkpoints, tripName, area } = useTrip();
  const { put, remove } = useMutate();
  const toast = useToast();
  const { theme } = useTheme();
  const friends = useFriends();
  const now = useNow();
  const [name, setName] = useState(tripName ?? "");
  const [mode, setMode] = useState<"idle" | "draw" | "cp">("idle");
  const [draft, setDraft] = useState<LngLat[]>([]);
  const [fly, setFly] = useState<{ at: LngLat; zoom?: number; key: number } | null>(null);
  const [cpAt, setCpAt] = useState<LngLat | null>(null);
  const [cpName, setCpName] = useState("");
  const [cpEta, setCpEta] = useState(toLocalInput(Date.now() + 2 * 3600_000));
  const [dl, setDl] = useState<{ done: number; total: number } | null>(null);
  const [sharing, setSharing] = useState(false);
  const [friendsOpen, setFriendsOpen] = useState(false);
  const [pickOpen, setPickOpen] = useState(false);
  const [glow, setGlow] = useState(0);
  const [terrain, setTerrain] = useState<{ state: "reading" | "done" | "failed"; data?: Terrain; from?: Checkpoint } | null>(null);
  const [etaAuto, setEtaAuto] = useState(false);
  const { space } = useAfterlife();
  const route = useRoute();
  const offKey = `trail:offline:${space}`;
  const [offline, setOffline] = useState(() => localStorage.getItem(offKey) === "1");
  const saveOffline = async (poly: LngLat[]) => {
    setDl({ done: 0, total: 1 });
    try {
      const total = await downloadArea(poly, (done, t) => setDl({ done, total: t }));
      localStorage.setItem(offKey, "1");
      setOffline(true);
      toast(`${total} map tiles saved. This map now works with no signal.`, "happy");
    } catch {
      toast("Couldn't save the map for offline. Try again with a signal.", "error");
    } finally {
      setDl(null);
    }
  };
  /* the Map tab's "Place campfires" lands here: /plan/cp */
  useEffect(() => {
    if (route.segments[1] === "cp") setMode("cp");
  }, [route.segments[1]]);
  const memberIds = new Set(members.map((m) => m.id));
  const cps = checkpoints
    .filter((c) => typeof c.lat === "number")
    .map((c) => ({ id: c.id, name: c.name, at: [c.lng!, c.lat!] as LngLat, label: `${typeof c.ele === "number" ? `⛰ ${metres(c.ele)} · ` : ""}ETA ${clock(c.eta)}` }));

  /* Requirement 7.1–7.4: read the mountain where the campfire goes */
  const openCampfire = (p: LngLat) => {
    const prev = [...checkpoints].reverse().find((c) => typeof c.lat === "number") ?? null;
    setCpAt(p);
    setCpName("");
    setEtaAuto(false);
    setTerrain({ state: "reading", from: prev ?? undefined });
    play("pop");
    readTerrain(p, prev ? { id: prev.id, at: [prev.lng!, prev.lat!] } : null)
      .then((data) => {
        setTerrain({ state: "done", data, from: prev ?? undefined });
        if (data.leg && prev) {
          setCpEta(toLocalInput(prev.eta + data.leg.mins * 60_000));
          setEtaAuto(true);
        }
        play("chime");
      })
      .catch(() => setTerrain({ state: "failed", from: prev ?? undefined }));
  };

  const addMember = async (p: PublicProfile) => {
    await put("members", p.id, { name: p.name, color: p.color, publicKey: p.publicKey as unknown as Json });
    play("pop");
  };

  return (
    <div className="plan">
      <section className="al-card plan-map">
        <div className="plan-head">
          <form
            style={{ display: "flex", gap: 8, flex: 1 }}
            onSubmit={async (e) => {
              e.preventDefault();
              await put("settings", "trip", { name: name.trim() || "My trip", ...(area ? { area: area as unknown as Json } : {}) });
              toast("Trip named");
            }}
          >
            <input className="al-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Trip name, e.g. Blackwood Ridge Loop" aria-label="Trip name" />
            <button className="al-btn" style={{ flex: "none" }}>
              Save
            </button>
          </form>
        </div>
        <div className="map-tools">
          <motion.button
            className="al-btn"
            whileTap={{ scale: 0.95 }}
            onClick={async () => {
              play("whoosh");
              const p = await getPosition();
              if (p) setFly({ at: [p.lng, p.lat], zoom: 14, key: Date.now() });
              else toast("Couldn't get your location. Pan the map instead.", "error");
            }}
          >
            ◎ Locate me
          </motion.button>
          <motion.button className={`al-btn ${mode === "draw" ? "al-btn--primary" : ""}`} whileTap={{ scale: 0.95 }} onClick={() => { setMode(mode === "draw" ? "idle" : "draw"); setDraft([]); play("tick"); }}>
            ✎ {area ? "Redraw area" : "Draw trip area"}
          </motion.button>
          <motion.button className={`al-btn ${mode === "cp" ? "al-btn--primary" : ""}`} whileTap={{ scale: 0.95 }} onClick={() => { setMode(mode === "cp" ? "idle" : "cp"); play("tick"); }}>
            🔥 Place checkpoints
          </motion.button>
        </div>
        <AnimatePresence>
          {mode !== "idle" && (
            <motion.div className="map-hint" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              {mode === "draw" ? `Tap the map around your route (${draft.length} point${draft.length === 1 ? "" : "s"}).` : "Tap the map where each checkpoint is."}
              {mode === "draw" && (
                <span style={{ display: "inline-flex", gap: 6, marginInlineStart: 8 }}>
                  <button className="al-btn" style={{ minHeight: 34 }} disabled={!draft.length} onClick={() => setDraft((d) => d.slice(0, -1))}>
                    Undo
                  </button>
                  <button
                    className="al-btn al-btn--primary"
                    style={{ minHeight: 34 }}
                    disabled={draft.length < 3}
                    onClick={async () => {
                      const poly = draft;
                      await put("settings", "trip", { name: tripName ?? (name || "My trip"), area: poly as unknown as Json });
                      setMode("idle");
                      setDraft([]);
                      play("organ");
                      await saveOffline(poly);
                      // the locked area glows, then the haunted map opens on it
                      setGlow(Date.now());
                      play("chime");
                      setTimeout(() => {
                        toast("Area locked. Opening your map…", "happy");
                        navigate("/map");
                      }, 1700);
                    }}
                  >
                    Close &amp; lock
                  </button>
                </span>
              )}
            </motion.div>
          )}
        </AnimatePresence>
        <MapView
          dark={theme === "dark"}
          area={area}
          draft={mode === "draw" ? draft : undefined}
          checkpoints={cps}
          people={[]}
          flyTo={fly}
          glow={glow}
          height="min(52vh, 440px)"
          onClick={(p) => {
            if (mode === "draw") {
              setDraft((d) => [...d, p]);
              play("tick");
            } else if (mode === "cp") {
              openCampfire(p);
            }
          }}
        />
        {area && (
          <div className="al-sub" style={{ marginTop: 8, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", whiteSpace: "normal" }}>
            🔒 Trip area locked{offline ? " · map saved for offline on this phone" : ""}
            {!offline && (
              <button className="al-btn" style={{ minHeight: 34 }} onClick={() => void saveOffline(area)}>
                Save map offline
              </button>
            )}
          </div>
        )}
      </section>

      <div className="plan-cols">
        <section>
          <h2 className="al-h2">The party</h2>
          <StaggerList>
            {members.map((m) => (
              <div key={m.id} className="cp-row">
                <span className="dot-avatar" style={{ background: m.color, width: 34, height: 34, fontSize: 14 }}>
                  {m.name.slice(0, 1)}
                </span>
                <span className="al-title">
                  {m.name}
                  {m.id === me.id ? " (you)" : ""}
                </span>
                {m.id !== me.id ? (
                  <button className="al-iconbtn" aria-label={`Remove ${m.name}`} onClick={() => remove("members", m.id)}>
                    ×
                  </button>
                ) : (
                  <span />
                )}
              </div>
            ))}
          </StaggerList>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 10 }}>
            <button className="al-btn al-btn--primary" onClick={() => setPickOpen(true)}>
              + Add from friends
            </button>
            <button className="al-btn" onClick={() => setFriendsOpen(true)}>
              Friends · QR
            </button>
          </div>
          {!memberIds.has(me.id) && (
            <button className="al-btn al-btn--block" style={{ marginTop: 8 }} onClick={() => addMember(publicOf(me))}>
              Add myself
            </button>
          )}
          <div className="al-card" style={{ marginTop: 14, display: "grid", gap: 10 }}>
            <div className="al-sub" style={{ whiteSpace: "normal" }}>
              Give the trip link to someone at home. Their phone shows the same party, map and alarms as soon as any of you finds a signal.
            </div>
            <button className="al-btn al-btn--block" onClick={() => setSharing(true)}>
              Share with emergency contact
            </button>
          </div>
        </section>
        <section>
          <h2 className="al-h2">Checkpoints</h2>
          {checkpoints.length === 0 ? (
            <div className="al-sub" style={{ whiteSpace: "normal" }}>
              Tap “Place checkpoints”, then tap the map.
            </div>
          ) : (
            <StaggerList>
              {checkpoints.map((c, i) => (
                <div key={c.id} className="cp-row">
                  <span className="cp-num">{i + 1}</span>
                  <span className="al-grow">
                    <span className="al-title">
                      {c.name}
                      {typeof c.ele === "number" && <span className="ele-badge">⛰ {metres(c.ele)}</span>}
                    </span>
                    <span className="al-sub">
                      ETA {new Date(c.eta).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" })}
                      {c.eta < now ? " · passed" : ""}
                    </span>
                    {c.leg && (
                      <span className="al-sub leg-line">
                        {kmText(c.leg.km)} · ↑ {metres(c.leg.up)} ↓ {metres(c.leg.down)} · {minsText(c.leg.mins)} walk · grace {mins(graceFor(c.leg))}
                      </span>
                    )}
                  </span>
                  <button className="al-iconbtn" aria-label={`Remove ${c.name}`} onClick={() => remove("checkpoints", c.id)}>
                    ×
                  </button>
                </div>
              ))}
            </StaggerList>
          )}
          {checkpoints.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <TrailProfile checkpoints={checkpoints} compact />
            </div>
          )}
        </section>
      </div>

      <Sheet open={!!cpAt} onClose={() => setCpAt(null)} title="New campfire">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!cpAt || !cpName.trim()) return;
            const t = terrain?.state === "done" ? terrain.data : undefined;
            await put("checkpoints", newId(), {
              name: cpName.trim(),
              eta: new Date(cpEta).getTime(),
              lng: cpAt[0],
              lat: cpAt[1],
              ...(t ? { ele: t.ele } : {}),
              ...(t?.leg ? { leg: t.leg as unknown as Json } : {}),
            });
            play("chime");
            setCpAt(null);
          }}
        >
          <TerrainCard terrain={terrain} />
          <label className="al-field">
            <span>Name</span>
            <input className="al-input" value={cpName} onChange={(e) => setCpName(e.target.value)} placeholder="Ridge Hut" autoFocus required />
          </label>
          <label className="al-field">
            <span>
              Expected arrival{" "}
              {terrain?.state === "done" && terrain.data?.leg && <span className={`eta-badge ${etaAuto ? "" : "manual"}`}>{etaAuto ? "terrain-aware" : "set by you"}</span>}
            </span>
            <input
              className="al-input"
              type="datetime-local"
              value={cpEta}
              onChange={(e) => {
                setCpEta(e.target.value);
                setEtaAuto(false);
              }}
            />
          </label>
          <button className="al-btn al-btn--primary al-btn--block">Light this campfire</button>
        </form>
      </Sheet>

      <Sheet open={pickOpen} onClose={() => setPickOpen(false)} title="Add friends to this trip">
        {friends.length === 0 ? (
          <EmptyState title="No friends yet" mood="sleepy">
            Scan a friend's code first.
            <button className="al-btn" style={{ marginTop: 10 }} onClick={() => { setPickOpen(false); setFriendsOpen(true); }}>
              Open friends
            </button>
          </EmptyState>
        ) : (
          <ul className="al-list">
            {friends.map((f) => (
              <li key={f.id}>
                <button className="al-row" disabled={memberIds.has(f.id)} onClick={() => void addMember(f)}>
                  <span className="dot-avatar" style={{ background: f.color, width: 34, height: 34, fontSize: 14 }}>
                    {f.name.slice(0, 1)}
                  </span>
                  <span className="al-grow">
                    <span className="al-title">{f.name}</span>
                  </span>
                  <span className="chip">{memberIds.has(f.id) ? "On the trip ✓" : "Add"}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Sheet>

      <FriendsSheet open={friendsOpen} onClose={() => setFriendsOpen(false)} />
      <ShareSpace open={sharing} onClose={() => setSharing(false)} />
      <Brewing open={!!dl} label={dl ? `Saving the map for offline… ${dl.done}/${dl.total} tiles` : ""} />
    </div>
  );
}

/* ---------------- terrain card (Requirement 7.1–7.4) ---------------- */
function TerrainCard({ terrain }: { terrain: { state: "reading" | "done" | "failed"; data?: Terrain; from?: Checkpoint } | null }) {
  if (!terrain) return null;
  if (terrain.state === "reading")
    return (
      <div className="terrain-card reading" role="status">
        <Cauldron size={64} />
        <span>
          <b>Nyx is reading the mountain…</b>
          <span className="al-sub" style={{ display: "block" }}>
            Elevation along the way, from satellite terrain data
          </span>
        </span>
      </div>
    );
  if (terrain.state === "failed" || !terrain.data)
    return (
      <div className="terrain-card failed" role="status">
        No signal to read the mountain. Set the arrival time yourself; this campfire keeps the 15-minute grace.
      </div>
    );
  const { ele, leg } = terrain.data;
  const flat = leg ? (leg.km / FLAT_KMH) * 60 : 0;
  return (
    <motion.div className="terrain-card" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <div className="terrain-ele">
        <span aria-hidden>⛰</span>
        <b>{metres(ele)}</b>
        <span>above sea level</span>
      </div>
      {leg && terrain.from ? (
        <>
          <LegSparkline profile={leg.profile} />
          <div className="terrain-stats">
            <span>
              {kmText(leg.km)} from {terrain.from.name}
            </span>
            <span>↑ {metres(leg.up)}</span>
            <span>↓ {metres(leg.down)}</span>
          </div>
          <div className="terrain-nyx">
            <Bat size={30} />
            <span>
              Nyx reads the terrain: about <b>{minsText(leg.mins)}</b> at a hiker&apos;s pace
              {flat > 0 && Math.round(leg.mins) > Math.round(flat) + 1 ? ` (${minsText(flat)} on flat ground)` : ""}. Grace window{" "}
              <b>{mins(graceFor(leg))}</b>.
            </span>
          </div>
          <div className="terrain-cite">Hiking-speed model: Wood et al., PLOS ONE 2023 · terrain: Copernicus DEM</div>
        </>
      ) : (
        <div className="al-sub" style={{ whiteSpace: "normal" }}>
          Your first campfire is where the walk starts. Every campfire after it gets an arrival time that knows the climb.
        </div>
      )}
    </motion.div>
  );
}
