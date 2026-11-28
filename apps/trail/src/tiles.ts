/* Real topographic map tiles (OpenStreetMap data, OpenTopoMap rendering: contours, trails, huts) plus an
   offline downloader for a drawn area. Night mode inverts the same tiles on the GPU, so one download covers both.
   Tiles are fetched into the same Cache Storage bucket the service worker serves from, so a
   locked area keeps working with zero signal. */

export const TILE_CACHE = "trail-tiles";
export type LngLat = [number, number];

export const TILE_URL = "https://a.tile.opentopomap.org/{z}/{x}/{y}.png";

export const ATTRIBUTION =
  'Map data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, SRTM · Style © <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA)';

const lon2x = (lon: number, z: number) => Math.floor(((lon + 180) / 360) * 2 ** z);
const lat2y = (lat: number, z: number) => {
  const r = (lat * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z);
};
const x2lon = (x: number, z: number) => (x / 2 ** z) * 360 - 180;
const y2lat = (y: number, z: number) => {
  const n = Math.PI - (2 * Math.PI * y) / 2 ** z;
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
};

/** Ray-casting point-in-polygon on [lng, lat] pairs. */
export function inPolygon([x, y]: LngLat, poly: LngLat[]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]!;
    const [xj, yj] = poly[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Every tile (z/x/y) that touches the polygon, for zoom levels zMin..zMax, capped at `max`. */
export function tilesFor(poly: LngLat[], zMin = 11, zMax = 16, max = 1200) {
  const lons = poly.map((p) => p[0]);
  const lats = poly.map((p) => p[1]);
  const out: [number, number, number][] = [];
  for (let z = zMin; z <= zMax; z++) {
    const x0 = lon2x(Math.min(...lons), z), x1 = lon2x(Math.max(...lons), z);
    const y0 = lat2y(Math.max(...lats), z), y1 = lat2y(Math.min(...lats), z);
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++) {
        const center: LngLat = [x2lon(x + 0.5, z), y2lat(y + 0.5, z)];
        // keep a tile if its centre is inside, or (at low zoom) it is one of very few tiles
        if (z <= 13 || inPolygon(center, poly)) out.push([z, x, y]);
        if (out.length >= max) return out;
      }
  }
  return out;
}

/** Download the area's tiles into the offline cache (day and night use the same tiles), reporting progress. */
export async function downloadArea(poly: LngLat[], onProgress: (done: number, total: number) => void) {
  const list = tilesFor(poly);
  const urls = list.map(([z, x, y]) => TILE_URL.replace("{z}", String(z)).replace("{x}", String(x)).replace("{y}", String(y)));
  const cache = await caches.open(TILE_CACHE);
  let done = 0;
  const worker = async () => {
    while (urls.length) {
      const u = urls.pop()!;
      try {
        if (!(await cache.match(u))) {
          const r = await fetch(u, { mode: "cors" });
          if (r.ok) await cache.put(u, r);
        }
      } catch {
        /* skip a failed tile; the rest still work */
      }
      onProgress(++done, list.length);
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  return list.length;
}

export const centroid = (poly: LngLat[]): LngLat => [poly.reduce((s, p) => s + p[0], 0) / poly.length, poly.reduce((s, p) => s + p[1], 0) / poly.length];
