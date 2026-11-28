import { newId, type Json } from "@afterlife/kit";
import { createIdentity, sign, type Identity } from "./identity";
import type { Checkin, CheckinStatus } from "./logic";
import type { LngLat } from "./tiles";

type Put = (c: string, id: string, f: Record<string, Json>) => Promise<void>;

const BASE = { lat: 46.852, lng: -121.76 };
const at = (dLat: number, dLng: number) => ({ lat: BASE.lat + dLat, lng: BASE.lng + dLng });

export const SAMPLE_AREA: LngLat[] = [
  [-121.79, 46.84],
  [-121.71, 46.842],
  [-121.705, 46.895],
  [-121.78, 46.9],
];

/**
 * A day hike that is going fine, except Maya has not reached Ridge Hut, well past its ETA.
 * Every party member gets a real key pair and every check-in is genuinely signed, so the sample
 * exercises the same verification path as real use. You are one of the hikers.
 */
export async function loadSample(put: Put, me: Identity) {
  const now = Date.now();
  const H = 3600_000;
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

  const cps = [
    { id: newId(), name: "Trailhead", eta: now - 5 * H, ...at(0, 0) },
    { id: newId(), name: "Pine Lake", eta: now - 3 * H, ...at(0.012, 0.016) },
    { id: newId(), name: "Ridge Hut", eta: now - 40 * M, ...at(0.024, 0.008) },
    { id: newId(), name: "Summit", eta: now + 90 * M, ...at(0.034, 0.021) },
    { id: newId(), name: "Camp", eta: now + 4 * H, ...at(0.022, 0.032) },
  ];
  for (const c of cps) await put("checkpoints", c.id, { name: c.name, eta: c.eta, lat: c.lat, lng: c.lng });

  const jitter = (i: number) => (Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1 - 0.5) * 0.003;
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
  for (let i = 0; i < 4; i++) {
    await ck(party[i]!, i, 0, i * 2);
    await ck(party[i]!, i, 1, 10 + i * 4, "ok", i === 0 ? "Slow on the switchbacks, knee sore" : "");
  }
  await ck(party[1]!, 1, 2, -6, "ok", "Hut is warm. Waiting for Maya.");
  await ck(party[2]!, 2, 2, -2);
  await ck(party[3]!, 3, 2, 4, "ok", "Snow on the north side");
  await ck(party[0]!, 0, null, 95, "ok", "Taking a rest", { lat: BASE.lat + 0.018, lng: BASE.lng + 0.013 });
}
