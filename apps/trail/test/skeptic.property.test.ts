/**
 * Properties written from the wording of requirements 7–9 alone (the spec-skeptic method: see
 * .kiro/agents/spec-skeptic.md). Each one checks the implementation against an independent oracle written
 * from the requirement text, not against the implementation's own idea of the answer.
 */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { memberState, type Checkin, type Checkpoint } from "../src/logic";
import { graceFor, haversineKm, legFrom, samplePoints, searchRadiusKm, type Leg, type LngLat } from "../src/terrain";

const MIN = 60_000;

/* ---- oracles, straight from the requirement text ---- */
/** 7.3: Wood et al. (2023) Eq. 1, off-road coefficients, φ = |θ|, θ in degrees. */
const woodKmh = (thetaDeg: number) => Math.exp(1.536 - 0.00731 * Math.abs(thetaDeg) - 0.00965 * thetaDeg - 0.00187 * thetaDeg * thetaDeg);
/** 7.3: per-segment time summed; the slope uses metres over metres. */
function oracleMinutes(km: number, profile: number[]): number {
  const segKm = km / (profile.length - 1);
  let mins = 0;
  for (let i = 1; i < profile.length; i++) {
    const rise = profile[i]! - profile[i - 1]!;
    const theta = (Math.atan2(rise, segKm * 1000) * 180) / Math.PI;
    mins += (segKm / woodKmh(theta)) * 60;
  }
  return mins;
}
/** 8.1 */
const oracleGrace = (leg?: Leg) => (leg ? Math.max(10 * MIN, 0.2368 * leg.mins * MIN) : 15 * MIN);
/** 4.1–4.6 with 8.1–8.3. */
function oracleState(cps: Checkpoint[], all: Checkin[], now: number): { kind: string; lateBy?: number } {
  const ordered = [...cps].sort((a, b) => a.eta - b.eta || a.id.localeCompare(b.id));
  const mine = all.filter((c) => c.member === "m").sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
  const last = mine[mine.length - 1];
  if (last?.status === "help") return { kind: "help" };
  if (last?.status === "turned-back") return { kind: "safe-out" };
  let reached = -1;
  for (const c of mine) reached = Math.max(reached, ordered.findIndex((cp) => cp.id === c.checkpoint));
  if (ordered.length > 0 && reached === ordered.length - 1) return { kind: "finished" };
  const next = ordered[reached + 1];
  if (!next) return { kind: "on-track" };
  let due = next.eta;
  if (next.leg && reached >= 0) {
    const first = mine.find((c) => c.checkpoint === ordered[reached]!.id);
    if (first) due = Math.max(due, first.at + next.leg.mins * MIN);
  }
  return now > due + oracleGrace(next.leg) ? { kind: "overdue", lateBy: now - due } : { kind: "on-track" };
}

/* ---- arbitraries ---- */
const lngLat = fc.tuple(fc.double({ min: -179, max: 179, noNaN: true }), fc.double({ min: -60, max: 60, noNaN: true })) as fc.Arbitrary<LngLat>;
const profileArb = fc.array(fc.integer({ min: -400, max: 4800 }), { minLength: 2, maxLength: 50 });
const legArb = (from: string): fc.Arbitrary<Leg> =>
  fc.record({ km: fc.double({ min: 0.05, max: 20, noNaN: true }), mins: fc.double({ min: 1, max: 600, noNaN: true }) }).map(({ km, mins }) => ({
    from,
    km,
    up: 0,
    down: 0,
    mins,
    profile: [0, 0],
  }));
const tripArb = fc.integer({ min: 1, max: 5 }).chain((n) =>
  fc
    .tuple(
      fc.array(fc.integer({ min: 5, max: 240 }), { minLength: n, maxLength: n }),
      fc.array(fc.boolean(), { minLength: n, maxLength: n }),
      fc.array(fc.double({ min: 1, max: 400, noNaN: true }), { minLength: n, maxLength: n }),
    )
    .map(([gaps, hasLeg, legMins]) => {
      let t = 1_000 * MIN;
      return gaps.map((g, i): Checkpoint => {
        t += g * MIN;
        const leg = i > 0 && hasLeg[i] ? { from: `cp${i - 1}`, km: 1, up: 0, down: 0, mins: legMins[i]!, profile: [0, 0] } : undefined;
        return { id: `cp${i}`, name: `CP ${i}`, eta: t, ...(leg ? { leg } : {}) };
      });
    }),
);
const checkinsArb = (n: number) =>
  fc.array(
    fc.record({
      cp: fc.integer({ min: -1, max: n - 1 }),
      at: fc.integer({ min: 900 * MIN, max: 3_000 * MIN }),
      status: fc.constantFrom("ok", "ok", "ok", "help", "turned-back") as fc.Arbitrary<Checkin["status"]>,
    }),
    { maxLength: 8 },
  ).map((xs) => xs.map((x, i): Checkin => ({ id: `c${i}`, member: "m", checkpoint: x.cp < 0 ? "" : `cp${x.cp}`, status: x.status, note: "", at: x.at })));

describe("Requirement 7: arrival times that know the terrain", () => {
  it("7.2: samples include both ends, at most 50, and at least one every 100 m", () => {
    fc.assert(
      fc.property(lngLat, lngLat, (a, b) => {
        const pts = samplePoints(a, b);
        const km = haversineKm(a, b);
        expect(pts.length).toBeGreaterThanOrEqual(2);
        expect(pts.length).toBeLessThanOrEqual(50);
        expect(pts[0]![0]).toBeCloseTo(a[0], 9);
        expect(pts[0]![1]).toBeCloseTo(a[1], 9);
        expect(pts[pts.length - 1]![0]).toBeCloseTo(b[0], 9);
        expect(pts[pts.length - 1]![1]).toBeCloseTo(b[1], 9);
        if (km <= 4.9) expect(km / (pts.length - 1)).toBeLessThanOrEqual(0.1 + 1e-9);
      }),
      { numRuns: 300 },
    );
  });

  it("7.2: climb and descent add up the rises and drops of the profile", () => {
    fc.assert(
      fc.property(fc.double({ min: 0.05, max: 10, noNaN: true }), profileArb, (km, profile) => {
        const leg = legFrom("x", km, profile);
        let up = 0;
        let down = 0;
        for (let i = 1; i < profile.length; i++) {
          const d = profile[i]! - profile[i - 1]!;
          if (d > 0) up += d;
          else down -= d;
        }
        expect(leg.up).toBeCloseTo(up, 6);
        expect(leg.down).toBeCloseTo(down, 6);
      }),
      { numRuns: 300 },
    );
  });

  it("7.3: predicted minutes equal the published model summed over segments", () => {
    fc.assert(
      fc.property(fc.double({ min: 0.05, max: 10, noNaN: true }), profileArb, (km, profile) => {
        const want = oracleMinutes(km, profile);
        expect(Math.abs(legFrom("x", km, profile).mins - want)).toBeLessThanOrEqual(want * 1e-9 + 1e-9);
      }),
      { numRuns: 300 },
    );
  });

  it("7.3: anchors: 1 km on the flat takes about 12.9 min, and a 10% grade is slower", () => {
    expect(legFrom("x", 1, [500, 500]).mins).toBeCloseTo(60 / Math.exp(1.536), 6);
    const tenPercent = legFrom("x", 1, [500, 600]).mins;
    expect(tenPercent).toBeGreaterThan(60 / Math.exp(1.536));
    expect(tenPercent).toBeLessThan(25);
  });
});

describe("Requirement 8: a grace window that fits the leg", () => {
  it("8.1: grace is max(10 min, 23.68% of the predicted time); no leg keeps 15 min", () => {
    fc.assert(
      fc.property(legArb("x"), (leg) => {
        expect(graceFor(leg)).toBeCloseTo(oracleGrace(leg), 6);
        expect(graceFor(undefined)).toBe(15 * MIN);
        expect(graceFor(null)).toBe(15 * MIN);
      }),
      { numRuns: 300 },
    );
  });

  it("8.2–8.3 and 4.3–4.6: memberState agrees with the requirement-text oracle", () => {
    fc.assert(
      fc.property(
        tripArb.chain((cps) => fc.tuple(fc.constant(cps), checkinsArb(cps.length), fc.integer({ min: 900 * MIN, max: 3_200 * MIN }))),
        ([cps, all, now]) => {
          const want = oracleState(cps, all, now);
          const got = memberState("m", cps, all, now);
          expect(got.kind).toBe(want.kind);
          if (got.kind === "overdue") expect(got.lateBy).toBeCloseTo(want.lateBy!, 6);
        },
      ),
      { numRuns: 500 },
    );
  });

  it("8.3: at exactly due + grace the member is not overdue; one millisecond later they are", () => {
    fc.assert(
      fc.property(legArb("cp0"), fc.integer({ min: 0, max: 300 }), (leg, lateMins) => {
        const cps: Checkpoint[] = [
          { id: "cp0", name: "A", eta: 1_000 * MIN },
          { id: "cp1", name: "B", eta: 1_030 * MIN, leg: { ...leg, from: "cp0" } },
        ];
        const arrived = 1_000 * MIN + lateMins * MIN;
        const all: Checkin[] = [{ id: "c", member: "m", checkpoint: "cp0", status: "ok", note: "", at: arrived }];
        const due = Math.max(cps[1]!.eta, arrived + leg.mins * MIN);
        const edge = due + oracleGrace(cps[1]!.leg);
        expect(memberState("m", cps, all, edge).kind).toBe("on-track");
        expect(memberState("m", cps, all, edge + 1).kind).toBe("overdue");
      }),
      { numRuns: 300 },
    );
  });
});

describe("Requirement 9: the search ring", () => {
  it("9.2: radius is the flat-ground walk since the last signed position, from 0 up to a 30 km cap", () => {
    fc.assert(
      fc.property(fc.integer({ min: -10 * 3_600_000, max: 40 * 3_600_000 }), (ms) => {
        const want = Math.min(30, Math.max(0, (ms / 3_600_000) * Math.exp(1.536)));
        expect(searchRadiusKm(ms)).toBeCloseTo(want, 9);
      }),
      { numRuns: 300 },
    );
  });
});
