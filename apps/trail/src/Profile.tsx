import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useId, useRef, useState } from "react";
import { play } from "@afterlife/kit";
import { kmText, metres, minsText } from "./elevation";
import type { Checkpoint } from "./logic";
import { buildRoute, snapToRoute, type RoutePoint } from "./route";
import type { LngLat } from "./terrain";

/** A leg's elevation profile as a tiny ridge, for the checkpoint sheet (Requirement 7.2). */
export function LegSparkline({ profile, height = 64 }: { profile: number[]; height?: number }) {
  const gid = useId();
  if (profile.length < 2) return null;
  const W = 300;
  const lo = Math.min(...profile);
  const hi = Math.max(...profile);
  const span = Math.max(30, hi - lo);
  const x = (i: number) => 6 + (i * (W - 12)) / (profile.length - 1);
  const y = (h: number) => height - 8 - ((h - lo) / span) * (height - 22);
  const line = profile.map((h, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(h).toFixed(1)}`).join(" ");
  return (
    <svg className="leg-spark" viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" role="img" aria-label="Elevation along this leg">
      <defs>
        <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.45" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <motion.path d={`${line} L${x(profile.length - 1)},${height} L${x(0)},${height} Z`} fill={`url(#${gid})`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8 }} />
      <path d={line} fill="none" stroke="var(--accent)" strokeWidth={2.5} strokeLinejoin="round" pathLength={1} className="pf-draw" />
      <circle cx={x(0)} cy={y(profile[0]!)} r={4} fill="var(--muted)" />
      <circle cx={x(profile.length - 1)} cy={y(profile[profile.length - 1]!)} r={5} fill="#ff7a45" className="spark-fire" />
    </svg>
  );
}

/** Someone in the party, for the profile: where they were last seen. */
export interface ProfilePerson {
  id: string;
  name: string;
  color: string;
  at: LngLat | null;
  alarm: boolean;
}

/** A little stick figure in the member's colour, feet at (x, y). Overdue ones pulse red. */
function Stickman({ x, y, color, name, alarm, scale = 1, seed = 0, tag = -25 }: { x: number; y: number; color: string; name: string; alarm: boolean; scale?: number; seed?: number; tag?: number }) {
  return (
    <g transform={`translate(${x.toFixed(1)},${y.toFixed(1)}) scale(${scale})`} className={`stick ${alarm ? "alarm" : ""}`} style={{ ["--d" as string]: `${(seed % 7) * 0.13}s` }}>
      {alarm && <ellipse cx={0} cy={0} rx={11} ry={3.6} className="stick-ring" />}
      <g stroke={color} strokeWidth={2.4} strokeLinecap="round" fill="none">
        <line x1={0} y1={-6} x2={-4} y2={0} className="leg l" />
        <line x1={0} y1={-6} x2={4} y2={0} className="leg r" />
        <line x1={0} y1={-6} x2={0} y2={-15} />
        <line x1={-5} y1={-12} x2={5} y2={-12} className="arms" />
      </g>
      <circle cx={0} cy={-18.5} r={3.6} fill={color} stroke="#0a0f14" strokeWidth={1} />
      {tag < -25 && <line x1={0} y1={-23} x2={0} y2={tag + 3} className="stick-tagline" />}
      <text x={0} y={tag} textAnchor="middle" className="stick-name">
        {alarm ? `${name} !` : name}
      </text>
    </g>
  );
}

const MODE_KEY = "trail:profile-mode";
const readMode = (): "2d" | "3d" => {
  try {
    return localStorage.getItem(MODE_KEY) === "3d" ? "3d" : "2d";
  } catch {
    return "2d";
  }
};

const busy = (i: number, crowd: Crowd) => crowd.some((c) => Math.abs(c.hit.i - i) <= 2);

/**
 * The whole route's elevation with every campfire and every hiker on it, built from the legs stored with the
 * checkpoints (7.1–7.5). Flat chart in 2D; in 3D the real route stands up as a ridge you can drag to turn.
 */
export function TrailProfile({ checkpoints, alarmAt, compact = false, people = [] }: { checkpoints: Checkpoint[]; alarmAt?: string[]; compact?: boolean; people?: ProfilePerson[] }) {
  const [mode, setMode] = useState<"2d" | "3d">(readMode);
  const { points, marks } = buildRoute(checkpoints);
  const setTo = (m: "2d" | "3d") => {
    setMode(m);
    play(m === "3d" ? "whoosh" : "tick");
    try {
      localStorage.setItem(MODE_KEY, m);
    } catch {
      /* private mode: the choice just isn't remembered */
    }
  };

  if (points.length < 2) {
    return (
      <div className="trail-profile empty">
        <span aria-hidden>⛰</span> Light two campfires and Nyx draws the climb between them.
      </div>
    );
  }

  let up = 0;
  let down = 0;
  let walk = 0;
  for (const m of marks) {
    up += m.cp.leg?.up ?? 0;
    down += m.cp.leg?.down ?? 0;
    walk += m.cp.leg?.mins ?? 0;
  }
  const total = points[points.length - 1]!.d;
  const late = new Set(alarmAt ?? []);
  const raw = people
    .filter((p) => p.at)
    .map((p, k) => ({ p, hit: snapToRoute(points, p.at!)!, k }))
    .filter((x) => x.hit)
    .sort((a, b) => a.hit.i - b.hit.i);
  // people standing at the same spot fan out side by side, with their name tags at staggered heights
  const crowd: Crowd = raw.map((x, idx) => {
    const group = raw.filter((y) => Math.abs(y.hit.i - x.hit.i) <= 2);
    const slot = group.indexOf(x);
    return { ...x, dx: (slot - (group.length - 1) / 2) * 15, tag: -25 - (slot % 2) * 11 - (idx % 3 === 2 ? 0 : 0) };
  });

  return (
    <figure className={`trail-profile ${compact ? "compact" : ""}`}>
      <figcaption>
        <b>Trail profile</b>
        <span>
          {kmText(total)} · ↑ {metres(up)} ↓ {metres(down)} · walk ≈ {minsText(walk)} <em>terrain-aware</em>
        </span>
        <span className="pf-toggle" role="group" aria-label="Profile view">
          <button aria-pressed={mode === "2d"} onClick={() => setTo("2d")}>
            2D
          </button>
          <button aria-pressed={mode === "3d"} onClick={() => setTo("3d")}>
            3D
          </button>
        </span>
      </figcaption>
      <AnimatePresence mode="wait" initial={false}>
        {mode === "2d" ? (
          <motion.div key="2d" initial={{ opacity: 0, rotateX: 50, y: 10 }} animate={{ opacity: 1, rotateX: 0, y: 0 }} exit={{ opacity: 0, rotateX: -40 }} transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }} style={{ transformPerspective: 900 }}>
            <Flat points={points} marks={marks} late={late} crowd={crowd} compact={compact} />
          </motion.div>
        ) : (
          <motion.div key="3d" initial={{ opacity: 0, rotateX: -60, scale: 0.92 }} animate={{ opacity: 1, rotateX: 0, scale: 1 }} exit={{ opacity: 0, rotateX: 50 }} transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }} style={{ transformPerspective: 900 }}>
            <Ridge points={points} marks={marks} late={late} crowd={crowd} compact={compact} />
          </motion.div>
        )}
      </AnimatePresence>
    </figure>
  );
}

type Crowd = { p: ProfilePerson; hit: { i: number; km: number }; k: number; dx: number; tag: number }[];
type Marks = ReturnType<typeof buildRoute>["marks"];

/* ---------------- 2D: distance along the route against height ---------------- */
function Flat({ points, marks, late, crowd, compact }: { points: RoutePoint[]; marks: Marks; late: Set<string>; crowd: Crowd; compact: boolean }) {
  const gid = useId();
  const W = 640;
  const H = compact ? 150 : 178;
  const pl = 14;
  const pr = 14;
  const pt = compact ? 40 : 46;
  const pb = 22;
  const total = points[points.length - 1]!.d || 1;
  const lo = Math.min(...points.map((p) => p.ele));
  const hi = Math.max(...points.map((p) => p.ele));
  const span = Math.max(60, hi - lo);
  const sx = (v: number) => pl + (v / total) * (W - pl - pr);
  const sy = (v: number) => H - pb - ((v - lo) / span) * (H - pt - pb);
  const line = points.map((p, i) => `${i ? "L" : "M"}${sx(p.d).toFixed(1)},${sy(p.ele).toFixed(1)}`).join(" ");
  const area = `${line} L${sx(total).toFixed(1)},${H - pb} L${sx(0).toFixed(1)},${H - pb} Z`;
  const pines = Array.from({ length: 22 }, (_, i) => ({ px: 10 + i * 29.5 + ((i * 37) % 11), s: 7 + ((i * 53) % 7) }));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Elevation profile from ${metres(lo)} to ${metres(hi)}`}>
      <defs>
        <linearGradient id={`${gid}-fill`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.35" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.02" />
        </linearGradient>
        <filter id={`${gid}-glow`} x="-20%" y="-50%" width="140%" height="200%">
          <feGaussianBlur stdDeviation="3" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      {pines.map((p, i) => (
        <path key={i} d={`M${p.px},${H - pb} l${p.s / 2},-${p.s * 1.6} l${p.s / 2},${p.s * 1.6} Z`} className="pf-pine" />
      ))}
      <motion.path d={area} fill={`url(#${gid}-fill)`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1 }} />
      <path d={line} fill="none" stroke="var(--accent)" strokeWidth={2.6} strokeLinejoin="round" filter={`url(#${gid}-glow)`} pathLength={1} className="pf-draw slow" />
      {marks.map((m, i) => {
        const prev = marks[i - 1];
        const isLate = late.has(m.cp.id);
        const leg = m.cp.leg;
        const x = sx(points[m.i]!.d);
        const y = sy(points[m.i]!.ele);
        return (
          <g key={m.cp.id}>
            {prev && isLate && <line x1={sx(points[prev.i]!.d)} x2={x} y1={H - pb + 6} y2={H - pb + 6} className="pf-late pf-draw" pathLength={1} />}
            {prev && leg && !compact && (
              <text x={(sx(points[prev.i]!.d) + x) / 2} y={H - 6} textAnchor="middle" className={`pf-leg ${isLate ? "late" : ""}`}>
                {leg.up >= leg.down ? `↑${Math.round(leg.up)} m` : `↓${Math.round(leg.down)} m`} · {minsText(leg.mins)}
              </text>
            )}
            <g transform={`translate(${x},${y})`} className={`pf-fire ${isLate ? "late" : ""}`}>
              <ellipse cx={0} cy={-6} rx={5} ry={8} className="f1" />
              <ellipse cx={0} cy={-4} rx={2.6} ry={4.6} className="f2" />
            </g>
            {busy(m.i, crowd) ? (
              <>
                <text x={Math.min(W - 40, Math.max(40, x))} y={y + 22} textAnchor="middle" className="pf-name below">
                  {m.cp.name}
                </text>
                <text x={Math.min(W - 40, Math.max(40, x))} y={y + 34} textAnchor="middle" className="pf-ele below">
                  {metres(points[m.i]!.ele)}
                </text>
              </>
            ) : (
              <>
                <text x={Math.min(W - 40, Math.max(40, x))} y={y - 31} textAnchor="middle" className="pf-name">
                  {m.cp.name}
                </text>
                <text x={Math.min(W - 40, Math.max(40, x))} y={y - 19} textAnchor="middle" className="pf-ele">
                  {metres(points[m.i]!.ele)}
                </text>
              </>
            )}
          </g>
        );
      })}
      {crowd.map(({ p, hit, k, dx, tag }) => (
        <Stickman key={p.id} x={sx(points[hit.i]!.d) + dx} y={sy(points[hit.i]!.ele)} color={p.color} name={p.name} alarm={p.alarm} seed={k} tag={tag} />
      ))}
    </svg>
  );
}

/* ---------------- 3D: the real route standing up as a ridge ---------------- */
const EXAGGERATION = 2;
function Ridge({ points, marks, late, crowd, compact }: { points: RoutePoint[]; marks: Marks; late: Set<string>; crowd: Crowd; compact: boolean }) {
  const gid = useId();
  const reduce = useReducedMotion();
  const W = 640;
  const H = compact ? 230 : 280;
  const [theta, setTheta] = useState(0.6);
  const [phi, setPhi] = useState(0.62);
  const drag = useRef<{ x: number; y: number; t: number; p: number } | null>(null);
  const spinning = useRef(true);

  /* a slow turn so the ridge reads as 3D, paused while you drag it */
  useEffect(() => {
    if (reduce) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      if (spinning.current && !drag.current) setTheta((t) => t + dt * 0.22);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reduce]);

  const lat0 = points.reduce((a, p) => a + p.lat, 0) / points.length;
  const lng0 = points.reduce((a, p) => a + p.lng, 0) / points.length;
  const k = Math.cos((lat0 * Math.PI) / 180);
  const lo = Math.min(...points.map((p) => p.ele));
  const local = points.map((p) => ({ x: (p.lng - lng0) * k * 111.32, y: (p.lat - lat0) * 110.57, z: ((p.ele - lo) / 1000) * EXAGGERATION }));
  const R = Math.max(0.2, ...local.map((q) => Math.hypot(q.x, q.y)));
  const s = (W * 0.36) / R;
  const ct = Math.cos(theta);
  const st = Math.sin(theta);
  const sp = Math.sin(phi);
  const cp = Math.cos(phi);
  const raw = (q: { x: number; y: number; z: number }) => {
    const xr = q.x * ct - q.y * st;
    const yr = q.x * st + q.y * ct;
    return { X: s * xr, Y: s * (yr * sp - q.z * cp), depth: yr };
  };
  // fit whatever angle you've dragged to inside the frame: no summit ever leaves the card
  const all = [...local.map(raw), ...local.map((q) => raw({ ...q, z: 0 })), raw({ x: 0, y: R * 1.15, z: 0 })];
  const minX = Math.min(...all.map((a) => a.X));
  const maxX = Math.max(...all.map((a) => a.X));
  const minY = Math.min(...all.map((a) => a.Y));
  const maxY = Math.max(...all.map((a) => a.Y));
  const top0 = compact ? 30 : 44;
  const fit = Math.min(1, (W - 40) / Math.max(1, maxX - minX), (H - top0 - 18) / Math.max(1, maxY - minY));
  const offX = W / 2 - ((minX + maxX) / 2) * fit;
  const offY = top0 + ((H - top0 - 18) - (maxY - minY) * fit) / 2 - minY * fit;
  const proj = (q: { x: number; y: number; z: number }) => {
    const r = raw(q);
    return { X: offX + r.X * fit, Y: offY + r.Y * fit, depth: r.depth };
  };
  const top = local.map(proj);
  const ground = local.map((q) => proj({ ...q, z: 0 }));
  const lateIdx = new Set<number>();
  marks.forEach((m, i) => {
    if (late.has(m.cp.id) && i > 0) for (let j = marks[i - 1]!.i; j < m.i; j++) lateIdx.add(j);
  });
  const walls = top
    .slice(1)
    .map((b, j) => {
      const a = top[j]!;
      const ga = ground[j]!;
      const gb = ground[j + 1]!;
      return { j, depth: (a.depth + b.depth) / 2, d: `M${ga.X.toFixed(1)},${ga.Y.toFixed(1)} L${a.X.toFixed(1)},${a.Y.toFixed(1)} L${b.X.toFixed(1)},${b.Y.toFixed(1)} L${gb.X.toFixed(1)},${gb.Y.toFixed(1)} Z` };
    })
    .sort((a, b) => a.depth - b.depth);
  const north = proj({ x: 0, y: R * 1.15, z: 0 });
  const centre = proj({ x: 0, y: 0, z: 0 });

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="pf-ridge"
      role="img"
      aria-label="The route in 3D. Drag to turn it."
      onPointerDown={(e) => {
        (e.target as Element).setPointerCapture?.(e.pointerId);
        drag.current = { x: e.clientX, y: e.clientY, t: theta, p: phi };
        spinning.current = false;
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        setTheta(d.t + (e.clientX - d.x) * 0.012);
        setPhi(Math.min(1.15, Math.max(0.22, d.p + (e.clientY - d.y) * 0.006)));
      }}
      onPointerUp={() => {
        drag.current = null;
      }}
      onDoubleClick={() => {
        spinning.current = !spinning.current;
      }}
    >
      <defs>
        <linearGradient id={`${gid}-wall`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.5" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.04" />
        </linearGradient>
        <linearGradient id={`${gid}-late`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="var(--danger)" stopOpacity="0.6" />
          <stop offset="100%" stopColor="var(--danger)" stopOpacity="0.05" />
        </linearGradient>
        <radialGradient id={`${gid}-disc`}>
          <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.14" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
        </radialGradient>
        <filter id={`${gid}-glow`} x="-20%" y="-50%" width="140%" height="200%">
          <feGaussianBlur stdDeviation="2.6" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <ellipse cx={centre.X} cy={centre.Y} rx={s * fit * R * 1.2} ry={s * fit * R * 1.2 * sp} fill={`url(#${gid}-disc)`} />
      <polyline points={ground.map((g) => `${g.X.toFixed(1)},${g.Y.toFixed(1)}`).join(" ")} fill="none" className="pf-shadow" />
      <g className="pf-north">
        <line x1={centre.X} y1={centre.Y} x2={north.X} y2={north.Y} />
        <text x={north.X} y={north.Y - 4} textAnchor="middle">
          N
        </text>
      </g>
      {walls.map((w) => (
        <path key={w.j} d={w.d} fill={`url(#${gid}-${lateIdx.has(w.j) ? "late" : "wall"})`} className="pf-wall" />
      ))}
      <polyline points={top.map((t) => `${t.X.toFixed(1)},${t.Y.toFixed(1)}`).join(" ")} fill="none" stroke="var(--accent)" strokeWidth={2.6} strokeLinejoin="round" filter={`url(#${gid}-glow)`} />
      {marks.map((m) => {
        const t = top[m.i]!;
        const g = ground[m.i]!;
        const isLate = late.has(m.cp.id);
        return (
          <g key={m.cp.id}>
            <line x1={g.X} y1={g.Y} x2={t.X} y2={t.Y} className="pf-stake" />
            <g transform={`translate(${t.X},${t.Y})`} className={`pf-fire ${isLate ? "late" : ""}`}>
              <ellipse cx={0} cy={-6} rx={5} ry={8} className="f1" />
              <ellipse cx={0} cy={-4} rx={2.6} ry={4.6} className="f2" />
            </g>
            {!compact && (
              <>
                {busy(m.i, crowd) ? (
                  <>
                    <text x={t.X} y={t.Y + 22} textAnchor="middle" className="pf-name below">
                      {m.cp.name}
                    </text>
                    <text x={t.X} y={t.Y + 34} textAnchor="middle" className="pf-ele below">
                      {metres(points[m.i]!.ele)}
                    </text>
                  </>
                ) : (
                  <>
                    <text x={t.X} y={t.Y - 30} textAnchor="middle" className="pf-name">
                      {m.cp.name}
                    </text>
                    <text x={t.X} y={t.Y - 18} textAnchor="middle" className="pf-ele">
                      {metres(points[m.i]!.ele)}
                    </text>
                  </>
                )}
              </>
            )}
          </g>
        );
      })}
      {crowd.map(({ p, hit, k: n, dx, tag }) => {
        const t = top[hit.i]!;
        return <Stickman key={p.id} x={t.X + dx} y={t.Y} color={p.color} name={p.name} alarm={p.alarm} seed={n} scale={1.1} tag={tag} />;
      })}
      <text x={W - 10} y={H - 8} textAnchor="end" className="pf-hint">
        drag to turn · height ×{EXAGGERATION}
      </text>
    </svg>
  );
}
