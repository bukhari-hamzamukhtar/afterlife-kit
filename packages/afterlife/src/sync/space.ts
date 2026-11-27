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
    }
    if (fromUrl !== null) {
      url.searchParams.delete("space");
      history.replaceState(history.state, "", url.toString());
    }
  }

  if (!current || !isValidSpace(current)) current = spaces[0]?.id ?? newId();
  if (!spaces.some((s) => s.id === current)) spaces = [{ id: current, name: defaultName }, ...spaces];
  saveSpaces(app, spaces);
  setCurrentSpace(app, current);
  return current;
}
