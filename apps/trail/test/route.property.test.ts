import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Checkpoint } from "../src/logic";
import { buildRoute, snapToRoute } from "../src/route";
import { legFrom } from "../src/terrain";

/** Random routes: 2–5 campfires near Paradise, each later one with a leg profile of 2–20 samples. */
const routeArb = fc.integer({ min: 2, max: 5 }).chain((n) =>
  fc
    .tuple(
      fc.array(fc.tuple(fc.double({ min: -0.02, max: 0.02, noNaN: true }), fc.double({ min: -0.02, max: 0.02, noNaN: true })), { minLength: n, maxLength: n }),
      fc.array(fc.array(fc.integer({ min: 1400, max: 2400 }), { minLength: 2, maxLength: 20 }), { minLength: n, maxLength: n }),
      fc.array(fc.double({ min: 0.05, max: 4, noNaN: true }), { minLength: n, maxLength: n }),
    )
    .map(([pos, profiles, kms]) =>
      pos.map(([dx, dy], i): Checkpoint => ({
        id: `cp${i}`,
        name: `CP ${i}`,
        eta: 1000 + i,
        lng: -121.73 + dx,
        lat: 46.79 + dy,
        ele: profiles[i]![profiles[i]!.length - 1],
        ...(i > 0 ? { leg: legFrom(`cp${i - 1}`, kms[i]!, [profiles[i - 1]![profiles[i - 1]!.length - 1]!, ...profiles[i]!.slice(1)]) } : {}),
      })),
    ),
);

describe("the 3D route behind the trail profile", () => {
  it("starts at 0 km, never goes backwards, and ends at the sum of the legs", () => {
    fc.assert(
      fc.property(routeArb, (cps) => {
        const { points } = buildRoute(cps);
        expect(points[0]!.d).toBe(0);
        for (let i = 1; i < points.length; i++) expect(points[i]!.d).toBeGreaterThanOrEqual(points[i - 1]!.d);
        const total = cps.reduce((a, c) => a + (c.leg?.km ?? 0), 0);
        expect(points[points.length - 1]!.d).toBeCloseTo(total, 9);
      }),
      { numRuns: 200 },
    );
  });

  it("puts every campfire exactly where it is, at the height its leg ends", () => {
    fc.assert(
      fc.property(routeArb, (cps) => {
        const { points, marks } = buildRoute(cps);
        expect(marks.length).toBe(cps.length);
        for (const m of marks) {
          const p = points[m.i]!;
          expect(p.lng).toBeCloseTo(m.cp.lng!, 9);
          expect(p.lat).toBeCloseTo(m.cp.lat!, 9);
          if (m.cp.leg) expect(p.ele).toBe(m.cp.leg.profile[m.cp.leg.profile.length - 1]);
        }
      }),
      { numRuns: 200 },
    );
  });

  it("snaps a point on the route to itself", () => {
    fc.assert(
      fc.property(routeArb, fc.nat(), (cps, k) => {
        const { points } = buildRoute(cps);
        const i = k % points.length;
        const hit = snapToRoute(points, [points[i]!.lng, points[i]!.lat])!;
        expect(hit.km).toBeCloseTo(0, 9);
        expect(points[hit.i]!.lng).toBeCloseTo(points[i]!.lng, 9);
        expect(points[hit.i]!.lat).toBeCloseTo(points[i]!.lat, 9);
      }),
      { numRuns: 200 },
    );
  });
});
