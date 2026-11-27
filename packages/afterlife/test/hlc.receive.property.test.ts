import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { receive, tick, encode, type Hlc } from "../src/core/hlc";

const hlcArb = (node: string) =>
  fc.record({
    ms: fc.integer({ min: 0, max: 2_000_000_000_000 }),
    counter: fc.integer({ min: 0, max: 5000 }),
    node: fc.constant(node),
  });

describe("HLC receive (Requirement 1.2)", () => {
  it("property 1b: after receiving a remote HLC, the local clock is strictly greater than it", () => {
    fc.assert(
      fc.property(hlcArb("local"), hlcArb("remote"), fc.integer({ min: 0, max: 2_000_000_000_000 }), (local, remote, now) => {
        const next = receive(local, remote, now);
        expect(encode(next) > encode({ ...remote, node: "local" }) || next.ms > remote.ms).toBe(true);
        expect(next.ms > remote.ms || (next.ms === remote.ms && next.counter > remote.counter)).toBe(true);
        // and the next local tick stays ahead too
        const after = tick(next, now);
        expect(after.ms > remote.ms || after.counter > remote.counter).toBe(true);
      }),
      { numRuns: 500 },
    );
  });
});
