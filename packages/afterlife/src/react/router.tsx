import { useSyncExternalStore } from "react";

/** A tiny hash router: works offline, from any static host, with no server rewrites. */
export interface Route {
  path: string;
  segments: string[];
  /** +1 when navigating deeper, -1 when going back up, 0 for siblings. */
  direction: -1 | 0 | 1;
}

let lastDepth = 0;
let current: Route = read();

function read(): Route {
  const raw = typeof location === "undefined" ? "" : location.hash.replace(/^#/, "");
  const path = raw.startsWith("/") ? raw : `/${raw}`;
  const segments = path.split("/").filter(Boolean).map(decodeURIComponent);
  const depth = segments.length;
  const direction = depth > lastDepth ? 1 : depth < lastDepth ? -1 : 0;
  lastDepth = depth;
  return { path, segments, direction };
}

function subscribe(fn: () => void) {
  const on = () => {
    current = read();
    fn();
  };
  window.addEventListener("hashchange", on);
  return () => window.removeEventListener("hashchange", on);
}

export function useRoute(): Route {
  return useSyncExternalStore(subscribe, () => current, () => current);
}

export function navigate(path: string, opts: { replace?: boolean } = {}) {
  const hash = `#${path}`;
  if (opts.replace) {
    history.replaceState(null, "", hash);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  } else {
    location.hash = path;
  }
}

/** Match "/customer/:id" against a route. Returns params or null. */
export function match(pattern: string, route: Route): Record<string, string> | null {
  const parts = pattern.split("/").filter(Boolean);
  if (parts.length !== route.segments.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i]!;
    const s = route.segments[i]!;
    if (p.startsWith(":")) params[p.slice(1)] = s;
    else if (p !== s) return null;
  }
  return params;
}
