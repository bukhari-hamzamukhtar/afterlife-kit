import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { GRACE_MS, memberState, nextCheckpoint, type Checkin, type Checkpoint } from "../src/logic";

const H = 3_600_000;

/** A plan of 2–6 checkpoints, an hour or more apart, starting at t=10h. */
const plan = fc.integer({ min: 2, max: 6 }).chain((n) =>
  fc.array(fc.integer({ min: 1, max: 4 }), { minLength: n, maxLength: n }).map((gaps) => {
    let t = 10 * H;
    return gaps.map((g, i): Checkpoint => {
      t += g * H;
      return { id: `cp${i}`, name: `CP ${i}`, eta: t };
    });
  }),
);

const ok = (id: string, cp: string, at: number): Checkin => ({ id, member: "m", checkpoint: cp, status: "ok", note: "", at });

describe("Requirement 4.1–4.2: overdue is measured against the next checkpoint's ETA", () => {
  it("property 8: a member who reached checkpoint k on time is never overdue before checkpoint k+1's ETA + grace", () => {
    fc.assert(
      fc.property(plan, fc.nat(), fc.double({ min: 0, max: 1, noNaN: true }), (cps, kRaw, frac) => {
        const k = kRaw % (cps.length - 1);
        const reached = cps[k]!;
        const next = cps[k + 1]!;
        const checkins = [ok("a", reached.id, reached.eta)];
        // any moment between arriving at k and the deadline for k+1
        const now = reached.eta + frac * (next.eta + GRACE_MS - reached.eta);
        const s = memberState("m", cps, checkins, now, GRACE_MS);
        expect(s.kind).not.toBe("overdue");
      }),
      { numRuns: 300 },
    );
  });

  it("property 9: once past checkpoint k+1's ETA + grace with no check-in there, the member is overdue at k+1", () => {
    fc.assert(
      fc.property(plan, fc.nat(), fc.integer({ min: 1, max: 10 * H }), (cps, kRaw, extra) => {
        const k = kRaw % (cps.length - 1);
        const checkins = [ok("a", cps[k]!.id, cps[k]!.eta)];
        const next = cps[k + 1]!;
        const s = memberState("m", cps, checkins, next.eta + GRACE_MS + extra, GRACE_MS);
        expect(s.kind).toBe("overdue");
        if (s.kind === "overdue") {
          expect(s.next.id).toBe(next.id);
          expect(s.lateBy).toBe(extra + GRACE_MS);
        }
      }),
      { numRuns: 300 },
    );
  });

  it("property 10: a ping that is not at a checkpoint never moves progress backwards", () => {
    fc.assert(
      fc.property(plan, fc.nat(), fc.integer({ min: 1, max: H }), (cps, kRaw, after) => {
        const k = kRaw % (cps.length - 1);
        const at = cps[k]!.eta;
        const withPing = [ok("a", cps[k]!.id, at), ok("b", "", at + after)];
        expect(nextCheckpoint("m", cps, withPing)?.id).toBe(cps[k + 1]!.id);
      }),
      { numRuns: 300 },
    );
  });
});
