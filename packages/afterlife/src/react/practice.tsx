import { useEffect, useMemo, useRef, useState } from "react";
import type { Doc, Json } from "../core/types";
import { useAfterlife } from "./provider";
import { useSpaces } from "./provider";
import { useMutate } from "./provider";
import { getCurrentSpace, openedFromLink, decideOnOpen, type SpaceEntry } from "../sync/space";

const practiceKey = (app: string) => `afterlife:${app}:practice`;
const practicePendingKey = (app: string) => `afterlife:${app}:practice-pending`;

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage blocked: lives for this session only */
  }
}

/** A set of app ids that have already run the "once per page load" effect */
const decidedApps = new Set<string>();

export interface PracticeOptions {
  load: (put: Put) => Promise<void>; // writes practice data into the current, empty space
  name: string; // name of a new practice space
  hasData: boolean; // the current space holds records
  onFresh?: (how: "open" | "import") => void; // after practice data finishes loading
}

export type Put = (collection: string, id: string, fields: Record<string, Json>) => Promise<void>;

export function usePractice(o: PracticeOptions): {
  importPractice: () => void;
  badges: Record<string, string>; // every practice space id -> "practice"
  isPractice: (id: string) => boolean;
  loading: boolean;
} {
  const { app, space } = useAfterlife();
  const spacesApi = useSpaces();
  const { create, remove } = spacesApi;
  const { put } = useMutate();
  const { load, name, hasData, onFresh } = o;

  const [practice, setPractice] = useState<string[]>(() => readJson<string[]>(practiceKey(app), []));
  const [pending, setPending] = useState<{ id: string; how: "open" | "import" } | null>(
    () => readJson<{ id: string; how: "open" | "import" } | null>(practicePendingKey(app), null),
  );
  const [loading, setLoading] = useState(false);
  const loadingRef = useRef<string | null>(null);

  // Effect 1: pending load - runs when pending id matches current space, no data, no load in flight
  useEffect(() => {
    if (!pending || pending.id !== space || hasData || loadingRef.current === space) {
      return;
    }

    loadingRef.current = space;
    setLoading(true);

    load(put)
      .then(() => {
        setPractice((prev) => {
          const next = [...prev, pending.id];
          writeJson(practiceKey(app), next);
          return next;
        });
        writeJson(practicePendingKey(app), null);
        setPending(null);
        setLoading(false);
        if (onFresh) {
          onFresh(pending.how);
        }
      })
      .catch(() => {
        setLoading(false);
        loadingRef.current = null;
      });
  }, [space, hasData, pending, app, load, put, onFresh]);

  // Effect 2: once per page load - decide on practice state
  useEffect(() => {
    if (decidedApps.has(app)) {
      return;
    }
    decidedApps.add(app);

    if (pending) {
      return;
    }

    const currentSpaceId = getCurrentSpace(app) ?? space;
    const practiceList = readJson<string[]>(practiceKey(app), []);
    const spacesList = spacesApi.spaces.map((s) => s.id);
    const decision = decideOnOpen({
      current: currentSpaceId,
      spaces: spacesList,
      practice: practiceList,
      hasData,
      fromLink: openedFromLink(),
    });

    if (decision.action === "fresh") {
      const id = create(name);
      writeJson(practicePendingKey(app), { id, how: "open" });
      for (const r of decision.remove) remove(r);
      const nextPracticeList = practiceList.filter((pid) => !decision.remove.includes(pid));
      writeJson(practiceKey(app), nextPracticeList);
      setPractice(nextPracticeList);
    }
  }, [app, space, hasData, pending, name, spacesApi, create, remove]);

  const badges = useMemo(() => {
    const result: Record<string, string> = {};
    for (const id of practice) {
      result[id] = "practice";
    }
    return result;
  }, [practice]);

  const isPractice = (id: string) => practice.includes(id);

  const importPractice = () => {
    const id = create(name);
    writeJson(practicePendingKey(app), { id, how: "import" });
  };

  return { importPractice, badges, isPractice, loading };
}
