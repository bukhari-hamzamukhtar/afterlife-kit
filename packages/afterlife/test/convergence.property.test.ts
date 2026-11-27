import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { createStore, type Store } from "../src/store/store";
import { memoryRelay, type RelayAdapter } from "../src/sync/relay";

/**
 * Correctness property 9 (strong form): replicas with skewed clocks perform random interleavings of
 * offline writes, pushes and pulls — each keeping its own pull cursor. After a final round where everyone
 * pushes and then pulls from where they left off, all replicas must show identical documents.
 */
type Action =
  | { t: "write"; r: number; doc: number; field: number; value: number }
  | { t: "push"; r: number }
  | { t: "pull"; r: number }
  | { t: "time"; r: number; ms: number };

const action: fc.Arbitrary<Action> = fc.oneof(
  fc.record({ t: fc.constant("write" as const), r: fc.nat(2), doc: fc.nat(2), field: fc.nat(1), value: fc.nat(99) }),
  fc.record({ t: fc.constant("push" as const), r: fc.nat(2) }),
  fc.record({ t: fc.constant("pull" as const), r: fc.nat(2) }),
  fc.record({ t: fc.constant("time" as const), r: fc.nat(2), ms: fc.integer({ min: 1, max: 5000 }) }),
);

let n = 0;
async function replica(skew: number) {
  let now = 1_700_000_000_000 + skew;
  const store = createStore({ name: `conv-${n++}-${Math.random()}`, now: () => now });
  await store.ready;
  return { store, cursor: 0, advance: (ms: number) => (now += ms) };
}

async function push(store: Store, relay: RelayAdapter, space: string) {
  const ops = store.outbox();
  if (ops.length) {
    await relay.push(space, ops);
    await store.ack(ops.map((o) => o.id));
  }
}

const snapshot = (s: Store) =>
  JSON.stringify(
    s
      .query("things")
      .map((d) => Object.fromEntries(Object.entries(d).sort(([a], [b]) => a.localeCompare(b))))
      .sort((a, b) => a.id.localeCompare(b.id)),
  );

describe("Property 9: convergence under offline interleavings", () => {
  it("all replicas converge after a final sync round", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(action, { maxLength: 40 }), fc.array(fc.integer({ min: -60_000, max: 60_000 }), { minLength: 3, maxLength: 3 }), async (actions, skews) => {
        const relay = memoryRelay();
        const space = "spaceForConvergenceTest01";
        const rs = await Promise.all(skews.map(replica));
        for (const a of actions) {
          const r = rs[a.r]!;
          if (a.t === "write") await r.store.put("things", `d${a.doc}`, { [`f${a.field}`]: a.value });
          else if (a.t === "push") await push(r.store, relay, space);
          else if (a.t === "pull") {
            const res = await relay.pull(space, r.cursor);
            await r.store.ingest(res.ops);
            r.cursor = res.cursor;
          } else r.advance(a.ms);
        }
        for (const r of rs) await push(r.store, relay, space);
        for (const r of rs) {
          const res = await relay.pull(space, r.cursor);
          await r.store.ingest(res.ops);
        }
        const snaps = rs.map((r) => snapshot(r.store));
        rs.forEach((r) => r.store.close());
        expect(snaps[1]).toBe(snaps[0]);
        expect(snaps[2]).toBe(snaps[0]);
      }),
      { numRuns: 150 },
    );
  });
});
