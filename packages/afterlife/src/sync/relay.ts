import { validateOp } from "../core/ops";
import type { Op } from "../core/types";
import { handleSync, memoryBlob } from "../server/relay";

export interface PullResult {
  ops: Op[];
  /** Server arrival time of the newest batch seen. Opaque to clients; pass it back on the next pull. */
  cursor: number;
}

export interface RelayAdapter {
  push(space: string, ops: Op[]): Promise<void>;
  pull(space: string, cursor: number): Promise<PullResult>;
}

/** Talks to the relay over HTTP: POST url {space, ops}, GET url?space&cursor. */
export function httpRelay(url: string): RelayAdapter {
  const base = () => new URL(url, typeof location === "undefined" ? "http://localhost" : location.href);
  return {
    async push(space, ops) {
      const res = await fetch(base(), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ space, ops }),
      });
      if (!res.ok) throw new Error(`push failed: ${res.status}`);
    },
    async pull(space, cursor) {
      const u = base();
      u.searchParams.set("space", space);
      u.searchParams.set("cursor", String(cursor));
      const res = await fetch(u, { cache: "no-store" });
      if (!res.ok) throw new Error(`pull failed: ${res.status}`);
      const data = (await res.json()) as { ops?: unknown; cursor?: unknown };
      const ops = Array.isArray(data.ops) ? data.ops.filter(validateOp) : [];
      return { ops, cursor: typeof data.cursor === "number" ? data.cursor : cursor };
    },
  };
}

/**
 * In-process relay that runs the real server handler over an in-memory blob store.
 * The server clock is a counter, so arrival order is exact.
 */
export function memoryRelay(): RelayAdapter {
  const blob = memoryBlob();
  let serverMs = 1_000_000;
  const now = () => (serverMs += 1);
  const call = async (req: Request) => {
    const res = await handleSync(req, blob, now);
    if (!res.ok) throw new Error(`relay ${res.status}: ${await res.text()}`);
    return res.json() as Promise<{ ops: Op[]; cursor: number }>;
  };
  return {
    async push(space, ops) {
      for (let i = 0; i < ops.length; i += 500) {
        await call(
          new Request("http://relay/api/sync", {
            method: "POST",
            body: JSON.stringify({ space, ops: ops.slice(i, i + 500) }),
          }),
        );
      }
    },
    async pull(space, cursor) {
      return call(new Request(`http://relay/api/sync?space=${space}&cursor=${cursor}`));
    },
  };
}
