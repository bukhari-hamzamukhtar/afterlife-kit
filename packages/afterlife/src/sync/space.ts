import { newId } from "../core/ids";

const SPACE_RE = /^[A-Za-z0-9_-]{22,64}$/;

/** A space id is 22–64 chars of [A-Za-z0-9_-] (≥128 bits when random). */
export function isValidSpace(s: string): boolean {
  return SPACE_RE.test(s);
}

/**
 * The space this device works in.
 * 1. `?space=<id>` in the URL wins (a shared link or QR code). It is then removed from the address bar.
 * 2. Otherwise the space saved on this device.
 * 3. Otherwise a fresh random space.
 * The result is persisted for future launches.
 */
export function resolveSpace(app: string): string {
  const key = `afterlife:${app}:space`;
  let space: string | null = null;

  if (typeof location !== "undefined") {
    const url = new URL(location.href);
    const fromUrl = url.searchParams.get("space");
    if (fromUrl && isValidSpace(fromUrl)) space = fromUrl;
    if (fromUrl !== null) {
      url.searchParams.delete("space");
      history.replaceState(history.state, "", url.toString());
    }
  }
  if (!space) {
    try {
      const saved = localStorage.getItem(key);
      if (saved && isValidSpace(saved)) space = saved;
    } catch {
      /* storage blocked */
    }
  }
  space ??= newId();
  try {
    localStorage.setItem(key, space);
  } catch {
    /* storage blocked: the space lives for this session only */
  }
  return space;
}
