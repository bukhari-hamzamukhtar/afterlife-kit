import { describe, it } from "vitest";
import { expect } from "vitest";
import * as fc from "fast-check";
import { loadSample } from "../src/sample";
import { useMutate } from "@afterlife/kit";

describe("Ledger practice property 7", () => {
  it("should generate entries and customers within the month of the load time", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: Date.UTC(2026, 0, 1), max: Date.UTC(2027, 0, 1) }), async (t) => {
        const docs: { c: string; f: Record<string, unknown> }[] = [];
        const put = async (c: string, _id: string, f: Record<string, unknown>) => {
          docs.push({ c, f });
        };
        await loadSample(put as never, "Test Shop", t);
        const month = 30 * 86400000;
        for (const d of docs.filter((x) => x.c === "entries")) {
          expect(d.f.at as number).toBeLessThanOrEqual(t);
          expect(d.f.at as number).toBeGreaterThanOrEqual(t - month);
        }
        for (const d of docs.filter((x) => x.c === "customers")) {
          expect(d.f.createdAt as number).toBeLessThanOrEqual(t);
          expect(d.f.createdAt as number).toBeGreaterThanOrEqual(t - month);
        }
      }),
      { numRuns: 60 }
    );
  });
});
