import type { Store } from "../store/store";
import type { RelayAdapter } from "./relay";

export type SyncState = "offline" | "syncing" | "synced" | "error";

export interface SyncStatus {
  state: SyncState;
  pending: number;
  lastSyncedAt: number | null;
}

export interface SyncEngine {
  start(): void;
  stop(): void;
  /** Debounced (500 ms) sync after a local write. */
  nudge(): void;
  syncNow(): Promise<void>;
  /** Same object reference until something changes (safe for useSyncExternalStore). */
  status(): SyncStatus;
  subscribe(fn: () => void): () => void;
}

export interface SyncEngineOptions {
  store: Store;
  relay: RelayAdapter;
  space: string;
  intervalMs?: number;
  isOnline?: () => boolean;
  now?: () => number;
}

const CHUNK = 500;

export function createSyncEngine({
  store,
  relay,
  space,
  intervalMs = 15_000,
  isOnline = () => (typeof navigator === "undefined" ? true : navigator.onLine),
  now = Date.now,
}: SyncEngineOptions): SyncEngine {
  let running = false;
  let inFlight: Promise<void> | null = null;
  let again = false;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let debounce: ReturnType<typeof setTimeout> | null = null;
  let cursor = 0;
  let unsubStore: () => void = () => {};
  let current: SyncStatus = {
    state: isOnline() ? "synced" : "offline",
    pending: store.pendingCount(),
    lastSyncedAt: null,
  };
  const subs = new Set<() => void>();

  const set = (patch: Partial<SyncStatus>) => {
    const next = { ...current, ...patch };
    if (next.state === current.state && next.pending === current.pending && next.lastSyncedAt === current.lastSyncedAt) return;
    current = next;
    subs.forEach((fn) => fn());
  };

  const schedule = (ms: number) => {
    if (!running) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void syncNow(), ms);
  };

  const once = async () => {
    if (!isOnline()) {
      set({ state: "offline", pending: store.pendingCount() });
      return;
    }
    set({ state: "syncing", pending: store.pendingCount() });
    try {
      const out = store.outbox();
      for (let i = 0; i < out.length; i += CHUNK) {
        const chunk = out.slice(i, i + CHUNK);
        await relay.push(space, chunk);
        await store.ack(chunk.map((o) => o.id));
      }
      const res = await relay.pull(space, cursor);
      await store.ingest(res.ops);
      cursor = res.cursor;
      await store.setMeta(`cursor:${space}`, cursor);
      failures = 0;
      set({ state: "synced", pending: store.pendingCount(), lastSyncedAt: now() });
      schedule(intervalMs);
    } catch {
      failures++;
      set({ state: isOnline() ? "error" : "offline", pending: store.pendingCount() });
      schedule(Math.min(60_000, 1000 * 2 ** failures)); // 2s, 4s, 8s … capped at 60s
    }
  };

  const syncNow = (): Promise<void> => {
    if (inFlight) {
      again = true;
      return inFlight;
    }
    inFlight = (async () => {
      do {
        again = false;
        await once();
      } while (again && running);
    })().finally(() => {
      inFlight = null;
    });
    return inFlight;
  };

  const onOnline = () => void syncNow();
  const onOffline = () => set({ state: "offline", pending: store.pendingCount() });

  return {
    start() {
      if (running) return;
      running = true;
      if (typeof window !== "undefined") {
        window.addEventListener("online", onOnline);
        window.addEventListener("offline", onOffline);
      }
      // Keep the pending count live for writes made while offline.
      unsubStore = store.subscribe(() => set({ pending: store.pendingCount() }));
      void store.getMeta(`cursor:${space}`).then((c) => {
        if (typeof c === "number") cursor = c;
        void syncNow();
      });
    },
    stop() {
      running = false;
      if (timer) clearTimeout(timer);
      if (debounce) clearTimeout(debounce);
      unsubStore();
      if (typeof window !== "undefined") {
        window.removeEventListener("online", onOnline);
        window.removeEventListener("offline", onOffline);
      }
    },
    nudge() {
      if (!running) return;
      if (debounce) clearTimeout(debounce);
      debounce = setTimeout(() => void syncNow(), 500);
    },
    syncNow,
    status: () => current,
    subscribe(fn) {
      subs.add(fn);
      return () => {
        subs.delete(fn);
      };
    },
  };
}
