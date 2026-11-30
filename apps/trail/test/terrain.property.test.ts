import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { memberState, type Checkin, type Checkpoint } from "../src/logic";
import { FLAT_KMH, GRACE_MS, graceFor, legFrom, searchRadiusKm, speedKmh, type Leg } from "../src/terrain";

const H = 3_600_000;
const M = 60_000;

/** The 4.2 rule exactly as it was before requirement 8, used as the oracle for property 21. */
function oldState(member: string, cps: Checkpoint[], all: Checkin[], now: number): string {
  const ordered = [...cps].sort((a, b) => a.eta - b.eta || a.id.localeCompare(b.id));
  const mine = all.filter((c) => c.member === member).sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
  const last = mine[mine.length - 1];
  if (last?.status === "help") return "help";
  if (last?.status === "turned-back") return "safe-out";
  let reached = -1;
  for (const c of mine) reached = Math.max(reached, ordered.findIndex((cp) => cp.id === c.checkpoint));
  if (ordered.length > 0 && reached === ordered.length - 1) return "finished";
  const next = ordered[reached + 1];
  return next && now > next.eta + GRACE_MS ? "overdue" : "on-track";
}

const tripArb = (withLegs: boolean) =>
  fc.integer({ min: 2, max: 5 }).chain((n) =>
    fc
      .tuple(fc.array(fc.integer({ min: 10, max: 180 }), { minLength: n, maxLength: n }), fc.array(fc.double({ min: 1, max: 300, noNaN: true }), { minLength: n, maxLength: n }))
      .map(([gaps, mins]) => {
        let t = 10 * H;
        return gaps.map((g, i): Checkpoint => {
          t += g * M;
          const leg: Leg | undefined = withLegs && i > 0 ? { from: `cp${i - 1}`, km: 1, up: 0, down: 0, mins: mins[i]!, profile: [0, 0] } : undefined;
          return { id: `cp${i}`, name: `CP ${i}`, eta: t, ...(leg ? { leg } : {}) };
        });
      }),
  );
const checkinsArb = (n: number) =>
  fc
    .array(fc.record({ cp: fc.integer({ min: -1, max: n - 1 }), at: fc.integer({ min: 9 * H, max: 30 * H }) }), { maxLength: 6 })
    .map((xs) => xs.map((x, i): Checkin => ({ id: `c${i}`, member: "m", checkpoint: x.cp < 0 ? "" : `cp${x.cp}`, status: "ok", note: "", at: x.at })));

describe("Property 17: speed is positive and capped", () => {
  it("0 < speedKmh(θ) ≤ 4.66 for θ in [-60°, 60°]", () => {
    fc.assert(
      fc.property(fc.double({ min: -60, max: 60, noNaN: true }), (theta) => {
        const v = speedKmh(theta);
        expect(v).toBeGreaterThan(0);
        expect(v).toBeLessThanOrEqual(4.66);
      }),
      { numRuns: 300 },
    );
  });
});

describe("Property 18: climbing costs time", () => {
  it("raising the end of an uphill profile never makes the leg faster", () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0.05, max: 10, noNaN: true }),
        fc.array(fc.integer({ min: 0, max: 200 }), { minLength: 1, maxLength: 20 }),
        fc.integer({ min: 0, max: 500 }),
        (km, rises, extra) => {
          const profile = rises.reduce<number[]>((p, r) => [...p, p[p.length - 1]! + r], [1000]);
          const raised = [...profile.slice(0, -1), profile[profile.length - 1]! + extra];
          expect(legFrom("x", km, raised).mins).toBeGreaterThanOrEqual(legFrom("x", km, profile).mins - 1e-9);
        },
      ),
      { numRuns: 300 },
    );
  });

  it("below the 14° critical gradient, a longer leg with the same profile never takes less time", () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0.05, max: 10, noNaN: true }),
        fc.double({ min: 1, max: 5, noNaN: true }),
        fc.array(fc.integer({ min: 0, max: 3000 }), { minLength: 2, maxLength: 30 }),
        (km, factor, profile) => {
          const segM = (km * 1000) / (profile.length - 1);
          const steepest = Math.max(...profile.slice(1).map((h, i) => (Math.atan(Math.abs(h - profile[i]!) / segM) * 180) / Math.PI));
          fc.pre(steepest <= 14);
          expect(legFrom("x", km * factor, profile).mins).toBeGreaterThanOrEqual(legFrom("x", km, profile).mins - 1e-9);
        },
      ),
      { numRuns: 300 },
    );
  });

  it("above the critical gradient a longer, gentler path can be faster (why trails switchback)", () => {
    const direct = legFrom("x", 0.3, [1000, 1200]).mins; // 33.7° straight up
    const switchback = legFrom("x", 0.8, [1000, 1200]).mins; // 14° over a longer line
    expect(switchback).toBeLessThan(direct);
  });
});

describe("Property 19: climb accounting", () => {
  it("up ≥ 0, down ≥ 0 and up - down = last - first", () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: -500, max: 5000 }), { minLength: 2, maxLength: 50 }), (profile) => {
        const leg = legFrom("x", 1, profile);
        expect(leg.up).toBeGreaterThanOrEqual(0);
        expect(leg.down).toBeGreaterThanOrEqual(0);
        expect(leg.up - leg.down).toBe(profile[profile.length - 1]! - profile[0]!);
      }),
      { numRuns: 300 },
    );
  });
});

describe("Property 20: grace window", () => {
  it("is at least 10 min, never shrinks as the leg grows, and falls back to GRACE_MS", () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 600, noNaN: true }), fc.double({ min: 0, max: 600, noNaN: true }), (a, b) => {
        const leg = (mins: number): Leg => ({ from: "x", km: 1, up: 0, down: 0, mins, profile: [0, 0] });
        expect(graceFor(leg(a))).toBeGreaterThanOrEqual(10 * M);
        if (a <= b) expect(graceFor(leg(b))).toBeGreaterThanOrEqual(graceFor(leg(a)));
        expect(graceFor(undefined)).toBe(GRACE_MS);
      }),
      { numRuns: 300 },
    );
  });
});

describe("Property 21: backwards compatible", () => {
  it("with no legs, memberState is exactly the old 4.2 rule", () => {
    fc.assert(
      fc.property(
        tripArb(false).chain((cps) => fc.tuple(fc.constant(cps), checkinsArb(cps.length), fc.integer({ min: 9 * H, max: 32 * H }))),
        ([cps, all, now]) => {
          expect(memberState("m", cps, all, now).kind).toBe(oldState("m", cps, all, now));
        },
      ),
      { numRuns: 400 },
    );
  });
});

describe("Property 22: never stricter than the plan", () => {
  it("whenever a member is overdue, now > next.eta + grace", () => {
    fc.assert(
      fc.property(
        tripArb(true).chain((cps) => fc.tuple(fc.constant(cps), checkinsArb(cps.length), fc.integer({ min: 9 * H, max: 32 * H }))),
        ([cps, all, now]) => {
          const s = memberState("m", cps, all, now);
          if (s.kind === "overdue") expect(now).toBeGreaterThan(s.next.eta + s.grace);
        },
      ),
      { numRuns: 400 },
    );
  });
});

describe("Property 23: a late arrival moves the deadline", () => {
  it("not overdue at the next checkpoint before first arrival + leg + grace", () => {
    fc.assert(
      fc.property(
        tripArb(true),
        fc.integer({ min: 0, max: 240 }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        (cps, lateMins, frac) => {
          const prev = cps[0]!;
          const next = cps[1]!;
          const arrived = prev.eta + lateMins * M;
          const all: Checkin[] = [{ id: "c", member: "m", checkpoint: prev.id, status: "ok", note: "", at: arrived }];
          const deadline = arrived + next.leg!.mins * M + graceFor(next.leg);
          const now = arrived + frac * (deadline - arrived);
          expect(memberState("m", cps, all, now).kind).not.toBe("overdue");
        },
      ),
      { numRuns: 300 },
    );
  });
});

describe("Property 24: the ring only grows", () => {
  it("starts at 0, never shrinks, is capped at 30 km and grows at FLAT_KMH below the cap", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 20 * H }), fc.integer({ min: 0, max: 20 * H }), (t1, t2) => {
        expect(searchRadiusKm(0)).toBe(0);
        const [a, b] = t1 <= t2 ? [t1, t2] : [t2, t1];
        expect(searchRadiusKm(b)).toBeGreaterThanOrEqual(searchRadiusKm(a));
        expect(searchRadiusKm(b)).toBeLessThanOrEqual(30);
        if ((a / H) * FLAT_KMH <= 30) expect(searchRadiusKm(a)).toBeCloseTo((a / H) * FLAT_KMH, 9);
      }),
      { numRuns: 300 },
    );
  });
});
