import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { Doc, Json } from "../core/types";
import { createStore, type Store } from "../store/store";
import { createSyncEngine, type SyncEngine, type SyncStatus } from "../sync/engine";
import { httpRelay } from "../sync/relay";
import { tabChannel } from "../sync/tabs";
import { resolveSpace } from "../sync/space";

interface AfterlifeValue {
  app: string;
  space: string;
  store: Store;
  engine: SyncEngine | null;
  shareUrl: string;
}

const Ctx = createContext<AfterlifeValue | null>(null);

export interface AfterlifeProviderProps {
  /** Short app id, used for the database and storage keys. */
  app: string;
  /** Relay endpoint. Defaults to "/api/sync" on the same origin. Pass null to stay local-only. */
  relayUrl?: string | null;
  children: ReactNode;
  fallback?: ReactNode;
}

export function AfterlifeProvider({ app, relayUrl = "/api/sync", children, fallback = null }: AfterlifeProviderProps) {
  const [value, setValue] = useState<AfterlifeValue | null>(null);

  useEffect(() => {
    let cancelled = false;
    const space = resolveSpace(app);
    const store = createStore({ name: `afterlife-${app}-${space}`, now: () => Date.now() });
    const channel = tabChannel(`afterlife-${app}-${space}`, store);
    let engine: SyncEngine | null = null;
    store.ready.then(() => {
      if (cancelled) return;
      if (relayUrl) {
        engine = createSyncEngine({ store, relay: httpRelay(relayUrl), space });
        engine.start();
      }
      const url = new URL(location.href);
      url.hash = "";
      url.search = `?space=${space}`;
      setValue({ app, space, store, engine, shareUrl: url.toString() });
    });
    return () => {
      cancelled = true;
      engine?.stop();
      channel.close();
    };
  }, [app, relayUrl]);

  if (!value) return <>{fallback}</>;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAfterlife(): AfterlifeValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAfterlife must be used inside <AfterlifeProvider>");
  return v;
}

function useStoreVersion(store: Store) {
  return useSyncExternalStore(store.subscribe, store.version, store.version);
}

/** Live list of documents in a collection. Re-renders on any change, local or synced. */
export function useCollection<T extends Record<string, Json>>(collection: string): Doc<T>[] {
  const { store } = useAfterlife();
  const version = useStoreVersion(store);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => store.query(collection) as Doc<T>[], [store, collection, version]);
}

export function useDoc<T extends Record<string, Json>>(collection: string, id: string | undefined): Doc<T> | undefined {
  const { store } = useAfterlife();
  const version = useStoreVersion(store);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => (id ? (store.get(collection, id) as Doc<T> | undefined) : undefined), [store, collection, id, version]);
}

/** Write helpers. Every call succeeds locally, instantly, with no network. */
export function useMutate() {
  const { store, engine } = useAfterlife();
  return useMemo(
    () => ({
      put: async (collection: string, id: string, fields: Record<string, Json>) => {
        await store.put(collection, id, fields);
        engine?.nudge();
      },
      remove: async (collection: string, id: string) => {
        await store.remove(collection, id);
        engine?.nudge();
      },
    }),
    [store, engine],
  );
}

const OFFLINE: SyncStatus = { state: "offline", pending: 0, lastSyncedAt: null };

export function useSyncStatus(): SyncStatus {
  const { engine, store } = useAfterlife();
  const status = useSyncExternalStore(
    (fn) => engine?.subscribe(fn) ?? (() => {}),
    () => engine?.status() ?? OFFLINE,
    () => engine?.status() ?? OFFLINE,
  );
  useStoreVersion(store);
  return status;
}

export function useOnline(): boolean {
  return useSyncExternalStore(
    (fn) => {
      window.addEventListener("online", fn);
      window.addEventListener("offline", fn);
      return () => {
        window.removeEventListener("online", fn);
        window.removeEventListener("offline", fn);
      };
    },
    () => navigator.onLine,
    () => true,
  );
}
