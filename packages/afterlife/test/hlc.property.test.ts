import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { tick, receive, encode, decode, compare, Hlc } from "../src/core/hlc";

describe("HLC correctness properties", () => {
  // Helper to generate valid node IDs (only alphanumeric chars)
  // Using a simple approach - generate and sanitize
  const validNode = fc.string({ minLength: 1, maxLength: 8 }).map((s) => {
    return s.replace(/[^a-zA-Z0-9]/g, "") || "node001";
  });

  // Property 1: HLC monotonicity
  // For any sequence of tick/receive calls with arbitrary (even decreasing) nowMs,
  // every produced HLC is strictly greater than the previous one.
  it("property 1: HLC is monotonic across tick/receive calls", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.tuple(
            fc.oneof(fc.constant("tick"), fc.constant("receive")),
            fc.integer({ min: -10000, max: 10000 }), // nowMs or remote ms
            validNode
          )
        ),
        (actions) => {
          let currentClock: Hlc = { ms: 0, counter: 0, node: "node001" };
          let prevEncoded = "";
          
          for (const [action, value, remoteNode] of actions) {
            const nowMs = Math.max(0, value); // Ensure non-negative for local events
            const remote: Hlc = { ms: Math.max(0, value), counter: Math.floor(Math.random() * 100), node: remoteNode };
            
            if (action === "tick") {
              currentClock = tick(currentClock, nowMs);
            } else {
              currentClock = receive(currentClock, remote, nowMs);
            }
            
            const currentEncoded = encode(currentClock);
            
            // Check monotonicity: each new HLC should be strictly greater
            if (prevEncoded !== "") {
              expect(compare(currentClock, decode(prevEncoded))).toBeGreaterThan(0);
              expect(currentEncoded > prevEncoded).toBe(true);
            }
            
            prevEncoded = currentEncoded;
          }
        }
      ),
      { numRuns: 200 }
    );
  });

  // Property 2: HLC encoding is order-preserving
  // For any two HLCs a, b: compare(a, b) has the same sign as encode(a) < encode(b)
  it("property 2: HLC encoding preserves order", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1000000 }),
        fc.integer({ min: 0, max: 99999 }),
        validNode,
        fc.integer({ min: 0, max: 1000000 }),
        fc.integer({ min: 0, max: 99999 }),
        validNode,
        (ms1, counter1, node1, ms2, counter2, node2) => {
          const a: Hlc = { ms: ms1, counter: counter1, node: node1 };
          const b: Hlc = { ms: ms2, counter: counter2, node: node2 };
          
          const encodedA = encode(a);
          const encodedB = encode(b);
          
          const compareResult = compare(a, b);
          const stringCompareResult = encodedA.localeCompare(encodedB);
          
          // compareResult should have same sign as stringCompareResult
          if (compareResult < 0) expect(stringCompareResult).toBeLessThan(0);
          if (compareResult > 0) expect(stringCompareResult).toBeGreaterThan(0);
          if (compareResult === 0) expect(stringCompareResult).toBe(0);
        }
      ),
      { numRuns: 200 }
    );
  });

  // Property 3: HLC round-trip
  // decode(encode(h)) equals h
  it("property 3: HLC round-trip encode/decode", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1000000 }),
        fc.integer({ min: 0, max: 99999 }),
        validNode,
        (ms, counter, node) => {
          const h: Hlc = { ms, counter, node };
          const encoded = encode(h);
          const decoded = decode(encoded);
          expect(decoded).toEqual(h);
        }
      ),
      { numRuns: 200 }
    );
  });

  // Additional property: counter overflow throws
  it("property: counter overflow throws error", () => {
    const clock: Hlc = { ms: 0, counter: 99999, node: "test" };
    
    // Tick with same ms should increment counter, causing overflow
    expect(() => tick(clock, 0)).toThrow("Counter overflow");
    
    // Receive with same ms and counter should also cause overflow
    const remote: Hlc = { ms: 0, counter: 99999, node: "other" };
    expect(() => receive(clock, remote, 0)).toThrow("Counter overflow");
  });
});