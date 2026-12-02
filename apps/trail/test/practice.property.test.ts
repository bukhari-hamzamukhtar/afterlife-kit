import { describe, it, expect, beforeAll } from "vitest";
import * as fc from "fast-check";
import { loadSample } from "../src/sample";
import { createIdentity, type Identity } from "../src/identity";
import { memberState, GRACE_MS, type Checkpoint, type Checkin } from "../src/logic";

describe("Ghost Trail practice property (property 6)", () => {
  let me: Identity;

  beforeAll(async () => {
    me = await createIdentity("Leo", "#ffb547");
  });

  it(
    "after loadSample, memberState reports exactly one member overdue (Maya) and no help requests; checkpoint ETAs within [t-4h, t+6h]",
    async () => {
      await fc.assert(
    fc.asyncProperty(
      fc.integer({ min: Date.UTC(2026, 0, 1), max: Date.UTC(2027, 0, 1) }),
      async (t) => {
        const db = new Map<string, Map<string, Record<string, unknown>>>();
        const put = async (c: string, id: string, f: Record<string, unknown>) => {
          if (!db.has(c)) db.set(c, new Map());
          db.get(c)!.set(id, { id, ...f });
        };
        await loadSample(put as never, me, t);
        const members = [...(db.get("members")?.values() ?? [])] as { id: string; name: string }[];
        const checkpoints = [...(db.get("checkpoints")?.values() ?? [])] as unknown as Checkpoint[];
        const checkins = [...(db.get("checkins")?.values() ?? [])] as unknown as Checkin[];
        const states = members.map((m) => ({
          m,
          s: memberState(m.id, checkpoints, checkins, t, GRACE_MS),
        }));
        expect(states.filter((x) => x.s.kind === "overdue").map((x) => x.m.name)).toEqual(["Maya"]);
        expect(states.some((x) => x.s.kind === "help")).toBe(false);
        for (const cp of checkpoints) {
          expect(cp.eta).toBeGreaterThanOrEqual(t - 4 * 3600000);
          expect(cp.eta).toBeLessThanOrEqual(t + 6 * 3600000);
        }
      }
    ),
        { numRuns: 12 },
      );
    },
    120000,
  );
});
