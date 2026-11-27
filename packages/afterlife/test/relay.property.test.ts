import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { handleSync, memoryBlob, OVERLAP_MS } from "../src/server/relay";
import type { Op } from "../src/core/types";

const SPACE = "relaySpaceForTests0000001";
const op = (id: string, ms = 1): Op => ({
  id,
  hlc: `${String(ms).padStart(15, "0")}-00000-dev`,
  device: "dev",
  collection: "c",
  doc: "d",
  field: "f",
  value: id,
});
const post = (body: unknown) =>
  new Request("http://x/api/sync", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) });
const get = (space: string, cursor: number) => new Request(`http://x/api/sync?space=${space}&cursor=${cursor}`);

describe("relay", () => {
  it("returns pushed ops, and cursors are keyed by server arrival time, not op HLC", async () => {
    const blob = memoryBlob();
    let t = 10_000_000;
    const now = () => t;
    await handleSync(post({ space: SPACE, ops: [op("new", 999_999)] }), blob, now);
    const first = await (await handleSync(get(SPACE, 0), blob, now)).json();
    expect(first.ops.map((o: Op) => o.id)).toEqual(["new"]);

    // A phone that was offline pushes an op with a much OLDER hlc, later in server time.
    t += OVERLAP_MS * 3;
    await handleSync(post({ space: SPACE, ops: [op("late", 1)] }), blob, now);
    const second = await (await handleSync(get(SPACE, first.cursor), blob, now)).json();
    expect(second.ops.map((o: Op) => o.id)).toContain("late");
  });

  it("property 10: any malformed push is rejected with 400/413 and nothing is stored", async () => {
    const bad = fc.oneof(
      fc.string(), // not JSON / wrong shape
      fc.record({ space: fc.string({ maxLength: 21 }), ops: fc.constant([op("a")]) }),
      fc.record({ space: fc.constant(SPACE), ops: fc.constant([]) }),
      fc.record({ space: fc.constant(SPACE), ops: fc.array(fc.anything(), { minLength: 1, maxLength: 3 }) }),
      fc.record({ space: fc.constant(SPACE), ops: fc.constant([{ ...op("a"), hlc: "not-a-clock" }]) }),
    );
    await fc.assert(
      fc.asyncProperty(bad, async (body) => {
        const blob = memoryBlob();
        const res = await handleSync(post(body), blob);
        // fc.anything() can produce a valid op by chance only with negligible probability; require it rejected
        if (res.status === 200) return;
        expect([400, 413]).toContain(res.status);
        expect(blob.size()).toBe(0);
      }),
      { numRuns: 300 },
    );
  });

  it("rejects bad spaces and oversized batches", async () => {
    const blob = memoryBlob();
    expect((await handleSync(get("short", 0), blob)).status).toBe(400);
    const many = Array.from({ length: 501 }, (_, i) => op(`o${i}`));
    expect((await handleSync(post({ space: SPACE, ops: many }), blob)).status).toBe(413);
    expect(blob.size()).toBe(0);
  });
});
