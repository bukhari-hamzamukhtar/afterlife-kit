import maplibregl, { type GeoJSONSource, type Map as MLMap } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import { ATTRIBUTION, TILE_URL, type LngLat } from "./tiles";

export interface MapPerson {
  id: string;
  name: string;
  color: string;
  trail: LngLat[];
  at: LngLat | null;
  live: boolean;
  alarm: boolean;
}
export interface MapCheckpoint {
  id: string;
  name: string;
  at: LngLat;
  label: string;
}
/** Requirement 9: how far someone could have walked since their last signed position. */
export interface MapRing {
  id: string;
  name: string;
  center: LngLat;
  km: number;
  /** Metres the ring grows per minute. */
  perMin: number;
}

const empty = { type: "FeatureCollection" as const, features: [] };
const NO_RINGS: MapRing[] = [];

/** A closed ring of `steps` points `km` from `center` (spherical destination formula). */
export function circle(center: LngLat, km: number, steps = 96): LngLat[] {
  const R = 6371;
  const [lng0, lat0] = center.map((v) => (v * Math.PI) / 180) as [number, number];
  const d = Math.max(km, 0.001) / R;
  const pts: LngLat[] = [];
  for (let i = 0; i <= steps; i++) {
    const brg = (2 * Math.PI * i) / steps;
    const lat = Math.asin(Math.sin(lat0) * Math.cos(d) + Math.cos(lat0) * Math.sin(d) * Math.cos(brg));
    const lng = lng0 + Math.atan2(Math.sin(brg) * Math.sin(d) * Math.cos(lat0), Math.cos(d) - Math.sin(lat0) * Math.sin(lat));
    pts.push([(lng * 180) / Math.PI, (lat * 180) / Math.PI]);
  }
  return pts;
}

const nightPaint = (dark: boolean) =>
  dark
    ? { "raster-brightness-min": 0.92, "raster-brightness-max": 0.06, "raster-hue-rotate": 180, "raster-saturation": -0.35, "raster-contrast": 0.12 }
    : { "raster-brightness-min": 0, "raster-brightness-max": 1, "raster-hue-rotate": 0, "raster-saturation": 0, "raster-contrast": 0 };

export function MapView({
  dark,
  area,
  draft,
  checkpoints,
  people,
  focus,
  onClick,
  flyTo,
  height = 460,
  className,
  cropToArea = false,
  rings = NO_RINGS,
  glow = 0,
  fitTo = null,
}: {
  dark: boolean;
  area?: LngLat[] | null;
  draft?: LngLat[];
  checkpoints: MapCheckpoint[];
  people: MapPerson[];
  focus?: string | null;
  onClick?: (p: LngLat) => void;
  flyTo?: { at: LngLat; zoom?: number; key: number } | null;
  height?: number | string;
  className?: string;
  /** Map tab: the drawn area is a crop, not a drawing. Fit it to the window, hide the outline, fence panning. */
  cropToArea?: boolean;
  /** Search rings to draw (Requirement 9.1). */
  rings?: MapRing[];
  /** Change this number to make the locked area glow once. */
  glow?: number;
  /** Fit the view to these points (e.g. a search ring). */
  fitTo?: { points: LngLat[]; key: number } | null;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MLMap | null>(null);
  const markers = useRef<maplibregl.Marker[]>([]);
  const fitted = useRef(false);
  const clickRef = useRef(onClick);
  clickRef.current = onClick;
  const [noGl, setNoGl] = useState(false);

  /* create once */
  useEffect(() => {
    if (!box.current) return;
    let m: MLMap;
    try {
      m = new maplibregl.Map({
        container: box.current,
        style: {
          version: 8,
          sources: { base: { type: "raster", tiles: [TILE_URL], tileSize: 256, attribution: ATTRIBUTION, maxzoom: 17 } },
          layers: [{ id: "base", type: "raster", source: "base", paint: { "raster-fade-duration": 250, ...nightPaint(dark) } }],
        },
        center: [-121.735, 46.795],
        zoom: 11,
        attributionControl: { compact: true },
      });
    } catch {
      // No WebGL (locked-down browsers, some VMs, old GPUs): keep the rest of the app alive.
      setNoGl(true);
      return;
    }
    // End-to-end tests and the demo recorder find real places on the map through this.
    (box.current as HTMLDivElement & { __map?: MLMap }).__map = m;
    m.addControl(new maplibregl.NavigationControl({ showCompass: true, visualizePitch: true }), "top-right");
    m.on("load", () => {
      m.addSource("area", { type: "geojson", data: empty });
      m.addLayer({ id: "area-fill", type: "fill", source: "area", paint: { "fill-color": "#7cc8ff", "fill-opacity": 0.08 } });
      m.addLayer({ id: "area-line", type: "line", source: "area", paint: { "line-color": "#7cc8ff", "line-width": 2, "line-dasharray": [2, 2] } });
      m.addSource("draft", { type: "geojson", data: empty });
      m.addLayer({ id: "draft-line", type: "line", source: "draft", paint: { "line-color": "#ffcf4a", "line-width": 3 } });
      m.addLayer({ id: "draft-pts", type: "circle", source: "draft", paint: { "circle-color": "#ffcf4a", "circle-radius": 6, "circle-stroke-color": "#000", "circle-stroke-width": 1.5 } });
      m.addSource("route", { type: "geojson", data: empty });
      m.addLayer({ id: "route", type: "line", source: "route", paint: { "line-color": "#ff7a45", "line-width": 3, "line-opacity": 0.7, "line-dasharray": [1, 2] } });
      m.addSource("rings", { type: "geojson", data: empty });
      m.addLayer({ id: "rings-fill", type: "fill", source: "rings", paint: { "fill-color": "#ff4d5e", "fill-opacity": 0.1 } });
      m.addLayer({ id: "rings-glow", type: "line", source: "rings", paint: { "line-color": "#ff4d5e", "line-width": 12, "line-opacity": 0.25, "line-blur": 8 } });
      m.addLayer({ id: "rings-line", type: "line", source: "rings", paint: { "line-color": "#ff8a95", "line-width": 2.5, "line-dasharray": [3, 2] } });
      m.addSource("trails", { type: "geojson", data: empty });
      m.addLayer({ id: "trails-glow", type: "line", source: "trails", paint: { "line-color": ["get", "color"], "line-width": 10, "line-opacity": ["get", "glow"], "line-blur": 6 } });
      m.addLayer({ id: "trails", type: "line", source: "trails", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": ["get", "color"], "line-width": 4, "line-opacity": ["get", "op"] } });
      m.fire("al-ready");
    });
    m.on("click", (e) => clickRef.current?.([e.lngLat.lng, e.lngLat.lat]));
    map.current = m;
    return () => m.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* day / night: invert luminance and swing hues back, so water stays blue and forest stays green */
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const apply = () => {
      for (const [k, v] of Object.entries(nightPaint(dark))) m.setPaintProperty("base", k, v);
    };
    if (m.isStyleLoaded()) apply();
    else m.once("load", apply);
  }, [dark]);

  /* data */
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const draw = () => {
      if (!m.getSource("area")) return;
      (m.getSource("area") as GeoJSONSource).setData(
        area && area.length > 2 && !cropToArea ? { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [[...area, area[0]!]] } } : empty,
      );
      (m.getSource("draft") as GeoJSONSource).setData(
        draft && draft.length
          ? {
              type: "FeatureCollection",
              features: [
                { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: draft.length > 1 ? draft : [draft[0]!, draft[0]!] } },
                ...draft.map((p) => ({ type: "Feature" as const, properties: {}, geometry: { type: "Point" as const, coordinates: p } })),
              ],
            }
          : empty,
      );
      (m.getSource("route") as GeoJSONSource).setData(
        checkpoints.length > 1 ? { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: checkpoints.map((c) => c.at) } } : empty,
      );
      (m.getSource("trails") as GeoJSONSource).setData({
        type: "FeatureCollection",
        features: people
          .filter((p) => p.trail.length > 1)
          .map((p) => ({
            type: "Feature" as const,
            properties: { color: p.color, op: focus && focus !== p.id ? 0.2 : 1, glow: focus && focus !== p.id ? 0 : 0.45 },
            geometry: { type: "LineString" as const, coordinates: p.trail },
          })),
      });
      (m.getSource("rings") as GeoJSONSource).setData({
        type: "FeatureCollection",
        features: rings.map((r) => ({
          type: "Feature" as const,
          properties: { id: r.id },
          geometry: { type: "Polygon" as const, coordinates: [circle(r.center, r.km)] },
        })),
      });

      markers.current.forEach((mk) => mk.remove());
      markers.current = [];
      for (const c of checkpoints) {
        const el = document.createElement("div");
        el.className = "cp-marker";
        el.innerHTML = `<div class="fire"><span></span><span></span></div><div class="cp-label">${c.name}<small>${c.label}</small></div>`;
        markers.current.push(new maplibregl.Marker({ element: el, anchor: "bottom" }).setLngLat(c.at).addTo(m));
      }
      for (const p of people) {
        if (!p.at) continue;
        const el = document.createElement("div");
        el.className = `person-marker${p.live ? " live" : ""}${p.alarm ? " alarm" : ""}`;
        el.style.setProperty("--c", p.color);
        el.style.opacity = focus && focus !== p.id ? "0.35" : "1";
        el.innerHTML = `<i></i><b>${p.name.slice(0, 1).toUpperCase()}</b><em>${p.name}${p.live ? " · live" : ""}</em>`;
        markers.current.push(new maplibregl.Marker({ element: el }).setLngLat(p.at).addTo(m));
      }

      if (!fitted.current && cropToArea && area && area.length > 2) {
        const b = new maplibregl.LngLatBounds(area[0]!, area[0]!);
        area.forEach((p) => b.extend(p));
        m.fitBounds(b, { padding: 8, duration: 1800 });
        const sw = b.getSouthWest(), ne = b.getNorthEast();
        const dx = (ne.lng - sw.lng) * 0.15, dy = (ne.lat - sw.lat) * 0.15;
        m.once("moveend", () => {
          m.setMaxBounds([[sw.lng - dx, sw.lat - dy], [ne.lng + dx, ne.lat + dy]]);
          m.setMinZoom(Math.max(0, m.getZoom() - 0.3));
        });
        fitted.current = true;
      }
      if (!fitted.current) {
        const focusPts: LngLat[] = [...checkpoints.map((c) => c.at), ...people.flatMap((p) => p.trail)];
        const pts: LngLat[] = focusPts.length > 1 ? focusPts : [...(area ?? [])];
        if (pts.length > 1) {
          const b = new maplibregl.LngLatBounds(pts[0]!, pts[0]!);
          pts.forEach((p) => b.extend(p));
          m.fitBounds(b, { padding: 60, duration: 2200, maxZoom: 15.5 });
          fitted.current = true;
        }
      }
    };
    if (m.getSource("area")) draw();
    else m.once("al-ready" as never, draw);
  }, [area, draft, checkpoints, people, focus, cropToArea, rings]);

  useEffect(() => {
    if (flyTo && map.current) map.current.flyTo({ center: flyTo.at, zoom: flyTo.zoom ?? 14, duration: 2200, essential: true });
  }, [flyTo]);

  /* a search ring breathes, so it reads as alive and urgent */
  const hasRings = rings.length > 0;
  useEffect(() => {
    const m = map.current;
    if (!m || !hasRings) return;
    let raf = 0;
    const t0 = performance.now();
    const tick = () => {
      if (m.getLayer("rings-fill")) {
        const k = (Math.sin((performance.now() - t0) / 520) + 1) / 2;
        m.setPaintProperty("rings-fill", "fill-opacity", 0.06 + 0.12 * k);
        m.setPaintProperty("rings-glow", "line-opacity", 0.15 + 0.35 * k);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [hasRings]);

  /* the locked area glows once, then settles */
  useEffect(() => {
    const m = map.current;
    if (!m || !glow) return;
    let raf = 0;
    const t0 = performance.now();
    const run = () => {
      if (!m.getLayer("area-fill")) return;
      const t = (performance.now() - t0) / 1600;
      const k = t >= 1 ? 0 : Math.sin(Math.PI * t);
      m.setPaintProperty("area-fill", "fill-color", k > 0 ? "#ffcf4a" : "#7cc8ff");
      m.setPaintProperty("area-fill", "fill-opacity", 0.08 + 0.42 * k);
      m.setPaintProperty("area-line", "line-color", k > 0 ? "#ffcf4a" : "#7cc8ff");
      m.setPaintProperty("area-line", "line-width", 2 + 4 * k);
      if (t < 1) raf = requestAnimationFrame(run);
    };
    raf = requestAnimationFrame(run);
    return () => cancelAnimationFrame(raf);
  }, [glow]);

  useEffect(() => {
    const m = map.current;
    if (!m || !fitTo || fitTo.points.length < 2) return;
    const b = new maplibregl.LngLatBounds(fitTo.points[0]!, fitTo.points[0]!);
    fitTo.points.forEach((p) => b.extend(p));
    m.fitBounds(b, { padding: 40, duration: 2000, maxZoom: 15.5 });
  }, [fitTo]);

  if (noGl)
    return (
      <div className={`map-box map-nogl ${className ?? ""}`} style={{ height }} role="note">
        <span aria-hidden>🗺️</span>
        <b>This browser can&apos;t draw the map</b>
        <span>WebGL is turned off here. Check-ins, alarms, search rings and the trail profile all still work.</span>
      </div>
    );
  return <div ref={box} className={`map-box ${className ?? ""}`} style={{ height }} />;
}
