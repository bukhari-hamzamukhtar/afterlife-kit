import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import { decode, encode, receive, tick, type Hlc } from "../core/hlc";
import { newId } from "../core/ids";
import { applyOp, docsOf, emptyState, type State } from "../core/merge";
import { validateOp } from "../core/ops";
import type { Doc, Json, Op } from "../core/types";

interface Schema extends DBSchema {
  ops: { key: string; value: Op };
  outbox: { key: string; value: Op };
  meta: { key: string; value: { key: string; value: Json } };
}

export interface Store {
  /** Resolves once stored ops are loaded and state is materialized. */
  ready: Promise<void>;
  /** Stable per-database device id (available after `ready`). */
  readonly device: string;
  put(collection: string, doc: string, fields: Record<string, Json>): Promise<Op[]>;
  /** Sets the reserved `_deleted` field to true. */
  remove(collection: string, doc: string): Promise<Op[]>;
  query(collection: string): Doc[];
  get(collection: string, doc: string): Doc | undefined;
  subscribe(fn: () => void): () => void;
  /** Increments on every change. */
  version(): number;
  /** Fires after a local put/remove has been persisted. */
  onLocalOps(fn: (ops: Op[]) => void): () => void;
  /** Merge remote ops. Skips invalid and already-known ops. Returns how many were new. */
  ingest(ops: Op[]): Promise<number>;
  /** Local ops not yet accepted by the relay, oldest first. */
  outbox(): Op[];
  pendingCount(): number;
  ack(ids: string[]): Promise<void>;
  getMeta(key: string): Promise<Json | undefined>;
  setMeta(key: string, value: Json): Promise<void>;
  close(): void;
}

export interface StoreOptions {
  name: string;
  now: () => number;
}

export function createStore({ name, now }: StoreOptions): Store {
  let db!: IDBPDatabase<Schema>;
  let clock: Hlc = { ms: 0, counter: 0, node: "pending" };
  let state: State = emptyState();
  let ver = 0;
  const known = new Set<string>();
  const pending = new Map<string, Op>();
  const subs = new Set<() => void>();
  const localSubs = new Set<(ops: Op[]) => void>();

  const changed = () => {
    ver++;
    subs.forEach((fn) => fn());
  };

  const ready = (async () => {
    db = await openDB<Schema>(name, 1, {
      upgrade(d) {
        d.createObjectStore("ops", { keyPath: "id" });
        d.createObjectStore("outbox", { keyPath: "id" });
        d.createObjectStore("meta", { keyPath: "key" });
      },
    });
    const savedDevice = await db.get("meta", "device");
    const device = typeof savedDevice?.value === "string" ? savedDevice.value : newId();
    if (!savedDevice) await db.put("meta", { key: "device", value: device });
    clock = { ms: 0, counter: 0, node: device };

    const [ops, out] = await Promise.all([db.getAll("ops"), db.getAll("outbox")]);
    for (const op of ops) {
      applyOp(state, op);
      known.add(op.id);
      // Never mint a clock at or below anything already stored, even if the phone's clock went backwards.
      clock = receive(clock, decode(op.hlc), 0);
    }
    for (const op of out.sort((a, b) => (a.hlc < b.hlc ? -1 : 1))) pending.set(op.id, op);
    changed();
  })();

  const writeLocal = async (collection: string, doc: string, fields: Record<string, Json>) => {
    await ready;
    const ops: Op[] = Object.entries(fields).map(([field, value]) => {
      clock = tick(clock, now());
      return { id: newId(), hlc: encode(clock), device: clock.node, collection, doc, field, value };
    });
    // One transaction: either every field of the write lands, or none do.
    const tx = db.transaction(["ops", "outbox"], "readwrite");
    for (const op of ops) {
      void tx.objectStore("ops").put(op);
      void tx.objectStore("outbox").put(op);
    }
    await tx.done;
    for (const op of ops) {
      applyOp(state, op);
      known.add(op.id);
      pending.set(op.id, op);
    }
    changed();
    localSubs.forEach((fn) => fn(ops));
    return ops;
  };

  return {
    ready,
    get device() {
      return clock.node;
    },
    put: writeLocal,
    remove: (collection, doc) => writeLocal(collection, doc, { _deleted: true }),
    query: (collection) => docsOf(state, collection) as Doc[],
    get(collection, doc) {
      const fields = state.get(collection)?.get(doc);
      if (!fields || fields.get("_deleted")?.value === true) return undefined;
      const out: Doc = { id: doc };
      for (const [k, v] of fields) out[k] = v.value;
      return out;
    },
    subscribe(fn) {
      subs.add(fn);
      return () => {
        subs.delete(fn);
      };
    },
    version: () => ver,
    onLocalOps(fn) {
      localSubs.add(fn);
      return () => {
        localSubs.delete(fn);
      };
    },
    async ingest(ops) {
      await ready;
      const fresh = ops.filter((op) => validateOp(op) && !known.has(op.id));
      if (fresh.length === 0) return 0;
      const tx = db.transaction("ops", "readwrite");
      for (const op of fresh) void tx.store.put(op);
      await tx.done;
      for (const op of fresh) {
        known.add(op.id);
        applyOp(state, op);
        clock = receive(clock, decode(op.hlc), now());
      }
      changed();
      return fresh.length;
    },
    outbox: () => [...pending.values()],
    pendingCount: () => pending.size,
    async ack(ids) {
      await ready;
      const tx = db.transaction("outbox", "readwrite");
      for (const id of ids) void tx.store.delete(id);
      await tx.done;
      let any = false;
      for (const id of ids) any = pending.delete(id) || any;
      if (any) changed();
    },
    async getMeta(key) {
      await ready;
      return (await db.get("meta", key))?.value;
    },
    async setMeta(key, value) {
      await ready;
      await db.put("meta", { key, value });
    },
    close() {
      db?.close();
    },
  };
}
