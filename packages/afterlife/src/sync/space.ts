import { newId } from "../core/ids";

const SPACE_RE = /^[A-Za-z0-9_-]{22,64}$/;

/** A space id is 22–64 chars of [A-Za-z0-9_-] (≥128 bits when random). */
export function isValidSpace(s: string): boolean {
  return SPACE_RE.test(s);
}

/** A space is one independent, separately synced set of data: a shop, a school, a team. */
export interface SpaceEntry {
  id: string;
  name: string;
}

const listKey = (app: string) => `afterlife:${app}:spaces`;
const currentKey = (app: string) => `afterlife:${app}:space`;

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage blocked: lives for this session only */
  }
}

export function listSpaces(app: string): SpaceEntry[] {
  const list = read<SpaceEntry[]>(listKey(app), []);
  return Array.isArray(list) ? list.filter((s) => s && isValidSpace(s.id) && typeof s.name === "string") : [];
}

export function saveSpaces(app: string, spaces: SpaceEntry[]) {
  write(listKey(app), spaces);
}

export function setCurrentSpace(app: string, id: string) {
  write(currentKey(app), id);
}

// Module state for tracking openedFromLink
let _openedFromLink = false;

export function openedFromLink(): boolean {
  return _openedFromLink;
}

/** The current space id saved on this device, or null. */
export function getCurrentSpace(app: string): string | null {
  try {
    const raw = localStorage.getItem(currentKey(app));
    if (!raw) return null;
    
    // Try direct string first (new format)
    if (isValidSpace(raw)) {
      return raw;
    }
    
    // Try parsed value (legacy format)
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "string" && isValidSpace(parsed)) {
      return parsed;
    }
    
    // Legacy nested format: { current: id }
    if (parsed && typeof parsed === "object" && isValidSpace(parsed.current)) {
      return parsed.current;
    }
    
    return null;
  } catch {
    return null;
  }
}

/**
 * The space this device works in, and the list of all spaces it knows.
 * 1. `?space=<id>` in the URL wins (a shared link or QR code). It is added to the list and removed from the address bar.
 * 2. Otherwise the space last used on this device.
 * 3. Otherwise a fresh random space.
 */
export function resolveSpace(app: string, defaultName = "My space"): string {
  let spaces = listSpaces(app);
  let current: string | null = null;

  // Migrate the single-space format used by earlier builds.
  try {
    const legacy = localStorage.getItem(currentKey(app));
    if (legacy && isValidSpace(legacy)) current = legacy;
    else if (legacy) current = (JSON.parse(legacy) as string | null) ?? null;
  } catch {
    /* ignore */
  }

  if (typeof location !== "undefined") {
    const url = new URL(location.href);
    const fromUrl = url.searchParams.get("space");
    if (fromUrl && isValidSpace(fromUrl)) {
      current = fromUrl;
      if (!spaces.some((s) => s.id === fromUrl)) spaces = [...spaces, { id: fromUrl, name: "Shared with me" }];
      _openedFromLink = true;
    } else {
      _openedFromLink = false;
    }
    if (fromUrl !== null) {
      url.searchParams.delete("space");
      history.replaceState(history.state, "", url.toString());
    }
  } else {
    _openedFromLink = false;
  }

  if (!current || !isValidSpace(current)) current = spaces[0]?.id ?? newId();
  if (!spaces.some((s) => s.id === current)) spaces = [{ id: current, name: defaultName }, ...spaces];
  saveSpaces(app, spaces);
  setCurrentSpace(app, current);
  return current;
}

/** Removes `id` from a device's list (Requirement 1.3, 1.4). Ids that are not in the list leave it unchanged. */
export function removeSpaceEntry(
  spaces: SpaceEntry[],
  current: string,
  id: string,
  fresh: () => SpaceEntry,
): { spaces: SpaceEntry[]; current: string } {
  const idx = spaces.findIndex((s) => s.id === id);
  if (idx === -1) {
    return { spaces, current };
  }

  const rest = spaces.slice();
  rest.splice(idx, 1);

  if (id !== current) {
    return { spaces: rest, current };
  }

  if (rest.length === 0) {
    const f = fresh();
    return { spaces: [f], current: f.id };
  }

  const newIndex = Math.min(idx, rest.length - 1);
  return { spaces: rest, current: rest[newIndex]!.id };
}

export type OpenDecision = { action: "keep" } | { action: "fresh"; remove: string[] };

/** What a page load does about practice data (Requirement 3.2–3.4). */
export function decideOnOpen(o: {
  current: string;
  spaces: string[];
  practice: string[];
  hasData: boolean;
  fromLink: boolean;
}): OpenDecision {
  const { current, spaces, practice, hasData, fromLink } = o;

  // Rule 1: fromLink -> keep
  if (fromLink) {
    return { action: "keep" };
  }

  // Rule 2: current is not practice and hasData -> keep
  const currentIsPractice = practice.includes(current);
  if (!currentIsPractice && hasData) {
    return { action: "keep" };
  }

  // Rule 3: Otherwise fresh
  // Build remove by iterating spaces in list order: include id when practice.includes(id), or when id === current and !hasData
  const remove: string[] = [];
  for (const id of spaces) {
    if (practice.includes(id) || (id === current && !hasData)) {
      remove.push(id);
    }
  }

  return { action: "fresh", remove };
}
