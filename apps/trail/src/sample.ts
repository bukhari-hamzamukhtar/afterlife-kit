import { newId, type Json } from "@afterlife/kit";
import { compact } from "./elevation";
import { createIdentity, sign, type Identity } from "./identity";
import type { Checkin, CheckinStatus } from "./logic";
import { haversineKm, legFrom, type Leg } from "./terrain";
import type { LngLat } from "./tiles";

type Put = (c: string, id: string, f: Record<string, Json>) => Promise<void>;

/**
 * A real day-hike loop above Paradise, on the south side of Mount Rainier. Checkpoint names are made up; the
 * ground is not. The elevation profiles below were sampled from the Copernicus DEM (via Open-Meteo) along the
 * straight line between each pair of campfires, exactly as Plan does it, so the sample works with no signal.
 */
const STOPS: { name: string; at: LngLat; ele: number; profile?: number[] }[] = [
  { name: "Trailhead", at: [-121.7353, 46.7865], ele: 1658 },
  { name: "Pine Lake", at: [-121.731, 46.7986], ele: 1883, profile: [1658, 1669, 1688, 1712, 1727, 1727, 1722, 1718, 1725, 1737, 1751, 1798, 1841, 1867, 1883] },
  { name: "Ridge Hut", at: [-121.7282, 46.8048], ele: 2132, profile: [1883, 1895, 1952, 2020, 2050, 2050, 2083, 2107, 2132] },
  { name: "Cold Creek", at: [-121.7165, 46.7962], ele: 1845, profile: [2132, 2117, 2060, 2025, 1997, 1993, 1993, 1987, 1959, 1951, 1946, 1933, 1898, 1862, 1845] },
  { name: "Camp", at: [-121.7253, 46.7875], ele: 1585, profile: [1845, 1851, 1858, 1804, 1731, 1712, 1685, 1689, 1683, 1663, 1637, 1609, 1585] },
];

export const SAMPLE_AREA: LngLat[] = [
  [-121.749, 46.777],
  [-121.703, 46.778],
  [-121.702, 46.814],
  [-121.748, 46.815],
];

/**
 * A day hike that is going fine, except Maya has not reached Ridge Hut: 40 minutes past her terrain-aware due time.
 * Every party member gets a real key pair and every check-in is genuinely signed, so the sample exercises the same
 * verification path as real use. You are one of the hikers.
 */
export async function loadSample(put: Put, me: Identity) {
  const now = Date.now();
  const M = 60_000;
  await put("settings", "trip", { name: "Blackwood Ridge Loop", area: SAMPLE_AREA as unknown as Json });
  // Optional demo role: "overdue" makes *this phone* the late hiker, so a real check-in from it clears the alarm.
  const role = (() => {
    try {
      return localStorage.getItem("trail:demoRole");
    } catch {
      return null;
    }
  })();
  const party =
    role === "overdue"
      ? [me, ...(await Promise.all([createIdentity("Daniel", "#7cc8ff"), createIdentity("Grace", "#8ef0a7"), createIdentity("Leo", "#ffb547")]))]
      : [...(await Promise.all([createIdentity("Maya", "#ff7ab6"), createIdentity("Daniel", "#7cc8ff"), createIdentity("Grace", "#8ef0a7")])), me];
  for (const p of party) await put("members", p.id, { name: p.name, color: p.color, publicKey: p.publicKey as unknown as Json });

  // Legs from the real profiles, then arrival times that follow them. Ridge Hut was due 45 minutes ago, and the
  // leader planned a 90-minute lunch at the hut before Cold Creek.
  const ids = STOPS.map(() => newId());
  const legs: (Leg | null)[] = STOPS.map((s, i) => (i && s.profile ? compact(legFrom(ids[i - 1]!, haversineKm(STOPS[i - 1]!.at, s.at), s.profile)) : null));
  const walk = (i: number) => legs[i]!.mins * M;
  const eta: number[] = [];
  eta[2] = now - 45 * M;
  eta[1] = eta[2] - walk(2);
  eta[0] = eta[1] - walk(1);
  eta[3] = eta[2] + walk(3) + 90 * M;
  eta[4] = eta[3] + walk(4);
  const cps = STOPS.map((s, i) => ({ id: ids[i]!, name: s.name, eta: Math.round(eta[i]!), lng: s.at[0], lat: s.at[1], ele: s.ele, leg: legs[i] }));
  for (const c of cps) {
    await put("checkpoints", c.id, { name: c.name, eta: c.eta, lat: c.lat, lng: c.lng, ele: c.ele, ...(c.leg ? { leg: c.leg as unknown as Json } : {}) });
  }

  const jitter = (i: number) => (Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1 - 0.5) * 0.0012;
  const ck = async (who: Identity, i: number, cp: number | null, late: number, status: CheckinStatus = "ok", note = "", pos?: { lat: number; lng: number }) => {
    const c = cp === null ? null : cps[cp]!;
    const content: Omit<Checkin, "id" | "sig"> = {
      member: who.id,
      checkpoint: c?.id ?? "",
      status,
      note,
      at: c ? c.eta + late * M : now - late * M,
      lat: pos?.lat ?? c!.lat + jitter(i * 7 + (cp ?? 9)),
      lng: pos?.lng ?? c!.lng + jitter(i * 13 + (cp ?? 9) + 3),
    };
    await put("checkins", newId(), { ...content, sig: await sign(who, content) } as unknown as Record<string, Json>);
  };
  const pineLate = [5, 2, 4, 6];
  for (let i = 0; i < 4; i++) {
    await ck(party[i]!, i, 0, i * 2);
    await ck(party[i]!, i, 1, pineLate[i]!, "ok", i === 0 ? "Slow on the switchbacks, knee sore" : "");
  }
  await ck(party[1]!, 1, 2, -6, "ok", "Hut is warm. Waiting for Maya.");
  await ck(party[2]!, 2, 2, -2);
  await ck(party[3]!, 3, 2, 4, "ok", "Snow on the north side");
  // Maya's last signed position: resting partway up the climb to the hut, 25 minutes ago.
  const [a, b] = [STOPS[1]!.at, STOPS[2]!.at];
  await ck(party[0]!, 0, null, 25, "ok", "Taking a rest", { lng: a[0] + (b[0] - a[0]) * 0.4, lat: a[1] + (b[1] - a[1]) * 0.4 });
}
