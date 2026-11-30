import { motion } from "motion/react";
import { useId } from "react";
import { kmText, metres, minsText } from "./elevation";
import type { Checkpoint } from "./logic";
import { haversineKm } from "./terrain";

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

interface Mark {
  cp: Checkpoint;
  x: number;
  y: number;
}

/** The whole route's elevation with every campfire on it, built from the legs stored with the checkpoints (7.1–7.5). */
export function TrailProfile({ checkpoints, alarmAt, compact = false }: { checkpoints: Checkpoint[]; alarmAt?: string[]; compact?: boolean }) {
  const gid = useId();
  const pts: { x: number; y: number }[] = [];
  const marks: Mark[] = [];
  let x = 0;
  let walk = 0;
  let up = 0;
  let down = 0;
  checkpoints.forEach((cp, i) => {
    const prev = checkpoints[i - 1];
    if (!prev) {
      const h = cp.ele ?? cp.leg?.profile[cp.leg.profile.length - 1];
      if (typeof h === "number") {
        pts.push({ x: 0, y: h });
        marks.push({ cp, x: 0, y: h });
      }
      return;
    }
    const leg = cp.leg;
    if (leg && leg.profile.length >= 2) {
      const seg = leg.km / (leg.profile.length - 1);
      if (!pts.length) marks.push({ cp: prev, x, y: leg.profile[0]! });
      leg.profile.forEach((h, k) => {
        if (k === 0 && pts.length) return;
        pts.push({ x: x + k * seg, y: h });
      });
      x += leg.km;
      walk += leg.mins;
      up += leg.up;
      down += leg.down;
      marks.push({ cp, x, y: leg.profile[leg.profile.length - 1]! });
    } else if (typeof cp.ele === "number" && typeof cp.lat === "number" && typeof prev.lat === "number" && pts.length) {
      x += haversineKm([prev.lng!, prev.lat], [cp.lng!, cp.lat]);
      pts.push({ x, y: cp.ele });
      marks.push({ cp, x, y: cp.ele });
    }
  });

  if (pts.length < 2) {
    return (
      <div className="trail-profile empty">
        <span aria-hidden>⛰</span> Light two campfires and Nyx draws the climb between them.
      </div>
    );
  }

  const W = 640;
  const H = compact ? 150 : 178;
  const pl = 14;
  const pr = 14;
  const pt = compact ? 40 : 46;
  const pb = 22;
  const lo = Math.min(...pts.map((p) => p.y));
  const hi = Math.max(...pts.map((p) => p.y));
  const span = Math.max(60, hi - lo);
  const sx = (v: number) => pl + (v / (x || 1)) * (W - pl - pr);
  const sy = (v: number) => H - pb - ((v - lo) / span) * (H - pt - pb);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(" ");
  const area = `${line} L${sx(x).toFixed(1)},${H - pb} L${sx(0).toFixed(1)},${H - pb} Z`;
  const pines = Array.from({ length: 22 }, (_, i) => ({ px: 10 + i * 29.5 + ((i * 37) % 11), s: 7 + ((i * 53) % 7) }));

  return (
    <figure className={`trail-profile ${compact ? "compact" : ""}`}>
      <figcaption>
        <b>Trail profile</b>
        <span>
          {kmText(x)} · ↑ {metres(up)} ↓ {metres(down)} · walk ≈ {minsText(walk)} <em>terrain-aware</em>
        </span>
      </figcaption>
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
          const late = alarmAt?.includes(m.cp.id);
          const leg = m.cp.leg;
          const midX = prev ? (sx(prev.x) + sx(m.x)) / 2 : 0;
          return (
            <g key={m.cp.id}>
              {prev && late && (
                <line x1={sx(prev.x)} x2={sx(m.x)} y1={H - pb + 6} y2={H - pb + 6} className="pf-late pf-draw" pathLength={1} />
              )}
              {prev && leg && !compact && (
                <text x={midX} y={H - 6} textAnchor="middle" className={`pf-leg ${late ? "late" : ""}`}>
                  {leg.up >= leg.down ? `↑${Math.round(leg.up)} m` : `↓${Math.round(leg.down)} m`} · {minsText(leg.mins)}
                </text>
              )}
              <g transform={`translate(${sx(m.x)},${sy(m.y)})`} className={`pf-fire ${late ? "late" : ""}`}>
                <ellipse cx={0} cy={-6} rx={5} ry={8} className="f1" />
                <ellipse cx={0} cy={-4} rx={2.6} ry={4.6} className="f2" />
              </g>
              <text x={Math.min(W - 40, Math.max(40, sx(m.x)))} y={sy(m.y) - 31} textAnchor="middle" className="pf-name">
                {m.cp.name}
              </text>
              <text x={Math.min(W - 40, Math.max(40, sx(m.x)))} y={sy(m.y) - 19} textAnchor="middle" className="pf-ele">
                {metres(m.y)}
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
