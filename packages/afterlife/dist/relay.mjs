// src/core/ops.ts
var isHlcString = (s) => {
  if (typeof s !== "string") return false;
  const parts = s.split("-");
  if (parts.length !== 3) return false;
  const [msStr, counterStr, node] = parts;
  if (msStr === void 0 || counterStr === void 0 || node === void 0) return false;
  if (msStr.length !== 15 || counterStr.length !== 5) return false;
  if (!/^\d+$/.test(msStr) || !/^\d+$/.test(counterStr)) return false;
  return true;
};
var validateOp = (x) => {
  if (x === null || typeof x !== "object") return false;
  const op = x;
  if (typeof op.id !== "string") return false;
  if (!isHlcString(op.hlc)) return false;
  if (typeof op.device !== "string") return false;
  if (typeof op.collection !== "string") return false;
  if (typeof op.doc !== "string") return false;
  if (typeof op.field !== "string") return false;
  if (!isValidJson(op.value)) return false;
  return true;
};
var isValidJson = (v) => {
  if (v === null) return true;
  if (typeof v === "number" || typeof v === "string" || typeof v === "boolean") return true;
  if (Array.isArray(v)) {
    return v.every((item) => isValidJson(item));
  }
  if (typeof v === "object") {
    for (const key in v) {
      if (Object.prototype.hasOwnProperty.call(v, key)) {
        if (!isValidJson(v[key])) return false;
      }
    }
    return true;
  }
  return false;
};

// src/server/relay.ts
var OVERLAP_MS = 12e4;
var MAX_OPS = 500;
var MAX_BYTES = 1024 * 1024;
var SPACE_RE = /^[A-Za-z0-9_-]{22,64}$/;
var json = (status, body) => new Response(status === 204 ? null : JSON.stringify(body), {
  status,
  headers: {
    "content-type": "application/json",
    "cache-control": "no-store",
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET,POST,OPTIONS",
    "access-control-allow-headers": "content-type"
  }
});
var pad = (n) => String(n).padStart(15, "0");
var keyMs = (key) => {
  const name = key.slice(key.lastIndexOf("/") + 1);
  return Number(name.slice(0, 15));
};
async function handleSync(req, blob, now = Date.now) {
  if (req.method === "OPTIONS") return json(204, null);
  const url = new URL(req.url);
  if (req.method === "POST") {
    const text = await req.text();
    if (text.length > MAX_BYTES) return json(413, { error: "Batch too large" });
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      return json(400, { error: "Body must be JSON" });
    }
    const { space, ops } = body ?? {};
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
    const ops = [];
    for (const b of batches) {
      try {
        const parsed = JSON.parse(b);
        if (Array.isArray(parsed)) {
          for (const op of parsed) if (validateOp(op)) ops.push(op);
        }
      } catch {
      }
    }
    const newest = keys.length ? keyMs(keys[keys.length - 1]) : 0;
    return json(200, { ops, cursor: Math.max(cursor, newest) });
  }
  return json(405, { error: "Method not allowed" });
}
function memoryBlob() {
  const files = /* @__PURE__ */ new Map();
  return {
    async put(key, body) {
      files.set(key, body);
    },
    async list(prefix) {
      return [...files.keys()].filter((k) => k.startsWith(prefix));
    },
    async get(key) {
      const v = files.get(key);
      if (v === void 0) throw new Error("not found");
      return v;
    },
    size: () => files.size
  };
}
function vercelBlob() {
  const urls = /* @__PURE__ */ new Map();
  const sdk = () => import("@vercel/blob");
  return {
    async put(key, body) {
      const { put } = await sdk();
      const res = await put(key, body, { access: "public", addRandomSuffix: false, contentType: "application/json" });
      urls.set(key, res.url);
    },
    async list(prefix) {
      const { list } = await sdk();
      const keys = [];
      let cursor;
      do {
        const page = await list({ prefix, cursor, limit: 1e3 });
        for (const b of page.blobs) {
          keys.push(b.pathname);
          urls.set(b.pathname, b.url);
        }
        cursor = page.hasMore ? page.cursor : void 0;
      } while (cursor);
      return keys;
    },
    async get(key) {
      const url = urls.get(key);
      if (!url) throw new Error(`unknown blob ${key}`);
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error(`blob fetch ${res.status}`);
      return res.text();
    }
  };
}
function createSyncHandler(blob) {
  let b = blob;
  return (req) => {
    b ??= vercelBlob();
    return handleSync(req, b);
  };
}
export {
  MAX_BYTES,
  MAX_OPS,
  OVERLAP_MS,
  createSyncHandler,
  handleSync,
  memoryBlob,
  vercelBlob
};
