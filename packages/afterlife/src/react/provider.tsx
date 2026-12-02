import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { Doc, Json } from "../core/types";
import { createStore, type Store } from "../store/store";
import { createSyncEngine, type SyncEngine, type SyncStatus } from "../sync/engine";
import { httpRelay } from "../sync/relay";
import { tabChannel } from "../sync/tabs";
import { newId } from "../core/ids";
import { listSpaces, resolveSpace, saveSpaces, setCurrentSpace, getCurrentSpace, removeSpaceEntry, type SpaceEntry } from "../sync/space";

export interface SpacesApi {
  spaces: SpaceEntry[];
  current: string;
  switchTo(id: string): void;
  /** Creates a new, empty space and switches to it. */
  create(name: string): string;
  rename(id: string, name: string): void;
  /** Removes a space and switches to another if necessary. */
  remove(id: string): void;
}

interface AfterlifeValue {
  app: string;
  space: string;
  store: Store;
  engine: SyncEngine | null;
  shareUrl: string;
  spaces: SpacesApi;
}

const Ctx = createContext<AfterlifeValue | null>(null);

export interface AfterlifeProviderProps {
  /** Short app id, used for the database and storage keys. */
  app: string;
  /** Relay endpoint. Defaults to "/api/sync" on the same origin. Pass null to stay local-only. */
  relayUrl?: string | null;
  /** Name given to the first space on a fresh device, e.g. "My shop". */
  defaultSpaceName?: string;
  children: ReactNode;
  fallback?: ReactNode;
}

export function AfterlifeProvider({
  app,
  relayUrl = "/api/sync",
  defaultSpaceName = "My space",
  children,
  fallback = null,
}: AfterlifeProviderProps) {
  const [value, setValue] = useState<AfterlifeValue | null>(null);
  const [space, setSpace] = useState(() => resolveSpace(app, defaultSpaceName));
  const [spaces, setSpaces] = useState<SpaceEntry[]>(() => listSpaces(app));

  const spacesApi = useMemo<SpacesApi>(
    () => ({
      spaces,
      current: space,
      switchTo(id) {
        if (id === space) return;
        setCurrentSpace(app, id);
        setValue(null);
        setSpace(id);
      },
      create(name) {
        const latest = listSpaces(app);
        const id = newId();
        const next = [...latest, { id, name: name.trim() || defaultSpaceName }];
        saveSpaces(app, next);
        setSpaces(next);
        setCurrentSpace(app, id);
        setValue(null);
        setSpace(id);
        return id;
      },
      rename(id, name) {
        const latest = listSpaces(app);
        const next = latest.map((s) => (s.id === id ? { ...s, name: name.trim() || s.name } : s));
        saveSpaces(app, next);
        setSpaces(next);
      },
      remove(id) {
        const latest = listSpaces(app);
        const current = getCurrentSpace(app) ?? space;
        const { spaces: nextSpaces, current: newCurrent } = removeSpaceEntry(latest, current, id, () => ({
          id: newId(),
          name: defaultSpaceName,
        }));
        saveSpaces(app, nextSpaces);
        setSpaces(nextSpaces);

        if (newCurrent !== current) {
          setCurrentSpace(app, newCurrent);
          setValue(null);
          setSpace(newCurrent);
        }

        try {
          indexedDB.deleteDatabase(`afterlife-${app}-${id}`);
        } catch {
          /* ignore */
        }
      },
    }),
    [app, space, spaces, defaultSpaceName],
  );

  const spacesApiRef = useRef(spacesApi);
  spacesApiRef.current = spacesApi;
  useEffect(() => {
    setValue((v) => (v ? { ...v, spaces: spacesApi } : v));
  }, [spacesApi]);

  useEffect(() => {
    let cancelled = false;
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
      setValue({ app, space, store, engine, shareUrl: url.toString(), spaces: spacesApiRef.current });
    });
    return () => {
      cancelled = true;
      engine?.stop();
      channel.close();
      store.close();
    };
  }, [app, relayUrl, space]);

  if (!value) return <>{fallback}</>;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** All spaces (shops, schools…) on this device, and actions to switch, create and rename them. */
export function useSpaces(): SpacesApi {
  return useAfterlife().spaces;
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
