import { validateOp } from "../core/ops.ts";
import type { Op } from "../core/types.ts";

/**
 * Stateless sync relay. Each push is stored as one immutable blob keyed by *server arrival time*:
 *   spaces/<space>/<ms:15 digits>-<random>.json
 * A pull returns every batch whose arrival time is >= cursor − OVERLAP_MS. Keying by arrival time (not by the ops'
 * HLC) is what lets a phone that was offline for days push old-timestamped changes and still have every other
 * device receive them. The overlap absorbs clock skew between serverless instances; re-sent ops are harmless
 * because merge is idempotent.
 */
export interface BlobLike {
  put(key: string, body: string): Promise<void>;
  /** All keys under the prefix (any order). */
  list(prefix: string): Promise<string[]>;
  get(key: string): Promise<string>;
}

export const OVERLAP_MS = 120_000;
export const MAX_OPS = 500;
export const MAX_BYTES = 1024 * 1024;
const SPACE_RE = /^[A-Za-z0-9_-]{22,64}$/;

const json = (status: number, body: unknown) =>
  new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "GET,POST,OPTIONS",
      "access-control-allow-headers": "content-type",
    },
  });

const pad = (n: number) => String(n).padStart(15, "0");
const keyMs = (key: string) => {
  const name = key.slice(key.lastIndexOf("/") + 1);
  return Number(name.slice(0, 15));
};

export async function handleSync(req: Request, blob: BlobLike, now: () => number = Date.now): Promise<Response> {
  if (req.method === "OPTIONS") return json(204, null);
  const url = new URL(req.url);

  if (req.method === "POST") {
    const text = await req.text();
    if (text.length > MAX_BYTES) return json(413, { error: "Batch too large" });
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return json(400, { error: "Body must be JSON" });
    }
    const { space, ops } = (body ?? {}) as { space?: unknown; ops?: unknown };
    if (typeof space !== "string" || !SPACE_RE.test(space)) return json(400, { error: "Invalid space" });
    if (!Array.isArray(ops) || ops.length === 0) return json(400, { error: "ops must be a non-empty array" });
    if (ops.length > MAX_OPS) return json(413, { error: `At most ${MAX_OPS} ops per push` });
    if (!ops.every(validateOp)) return json(400, { error: "Malformed op" });
    const ms = now();
    const key = `spaces/${space}/${pad(ms)}-${Math.random().toString(36).slice(2, 10)}.json`;
    await blob.put(key, JSON.stringify(ops));
    return json(200, { ok: true, accepted: ops.length, cursor: ms });
  }

  if (req.method === "GET") {
    const space = url.searchParams.get("space") ?? "";
    if (!SPACE_RE.test(space)) return json(400, { error: "Invalid space" });
    const cursor = Number(url.searchParams.get("cursor") ?? "0");
    if (!Number.isFinite(cursor) || cursor < 0) return json(400, { error: "Invalid cursor" });

    const from = cursor > 0 ? cursor - OVERLAP_MS : 0;
    const keys = (await blob.list(`spaces/${space}/`)).filter((k) => keyMs(k) >= from).sort();
    const batches = await Promise.all(keys.map((k) => blob.get(k).catch(() => "[]")));
    const ops: Op[] = [];
    for (const b of batches) {
      try {
        const parsed: unknown = JSON.parse(b);
        if (Array.isArray(parsed)) for (const op of parsed) if (validateOp(op)) ops.push(op);
      } catch {
        /* skip a corrupt batch rather than failing the whole pull */
      }
    }
    const newest = keys.length ? keyMs(keys[keys.length - 1]!) : 0;
    return json(200, { ops, cursor: Math.max(cursor, newest) });
  }

  return json(405, { error: "Method not allowed" });
}

/** In-memory BlobLike, used by tests and by memoryRelay. */
export function memoryBlob(): BlobLike & { size(): number } {
  const files = new Map<string, string>();
  return {
    async put(key, body) {
      files.set(key, body);
    },
    async list(prefix) {
      return [...files.keys()].filter((k) => k.startsWith(prefix));
    },
    async get(key) {
      const v = files.get(key);
      if (v === undefined) throw new Error("not found");
      return v;
    },
    size: () => files.size,
  };
}

/** BlobLike backed by Vercel Blob. The SDK reads BLOB_READ_WRITE_TOKEN from the environment. */
export function vercelBlob(): BlobLike {
  const urls = new Map<string, string>();
  const sdk = () => import("@vercel/blob");
  return {
    async put(key, body) {
      const { put } = await sdk();
      const res = await put(key, body, { access: "public", addRandomSuffix: false, contentType: "application/json" });
      urls.set(key, res.url);
    },
    async list(prefix) {
      const { list } = await sdk();
      const keys: string[] = [];
      let cursor: string | undefined;
      do {
        const page = await list({ prefix, cursor, limit: 1000 });
        for (const b of page.blobs) {
          keys.push(b.pathname);
          urls.set(b.pathname, b.url);
        }
        cursor = page.hasMore ? page.cursor : undefined;
      } while (cursor);
      return keys;
    },
    async get(key) {
      const url = urls.get(key);
      if (!url) throw new Error(`unknown blob ${key}`);
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error(`blob fetch ${res.status}`);
      return res.text();
    },
  };
}

/** The handler each app exports from api/sync.ts. */
export function createSyncHandler(blob?: BlobLike): (req: Request) => Promise<Response> {
  let b = blob;
  return (req) => {
    b ??= vercelBlob();
    return handleSync(req, b);
  };
}
