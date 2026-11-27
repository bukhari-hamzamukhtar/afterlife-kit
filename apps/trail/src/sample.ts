import { newId, type Json } from "@afterlife/kit";

type Put = (c: string, id: string, f: Record<string, Json>) => Promise<void>;

const BASE = { lat: 46.852, lng: -121.76 };
const at = (dLat: number, dLng: number) => ({ lat: BASE.lat + dLat, lng: BASE.lng + dLng });

/**
 * A day hike that is going fine, except one hiker has not reached Ridge Hut, well past its ETA.
 * Loading it triggers the overdue alarm, so judges see the core feature in seconds.
 */
export async function loadSample(put: Put) {
  const now = Date.now();
  const H = 3600_000;
  const M = 60_000;
  await put("settings", "trip", { name: "Blackwood Ridge Loop" });
  const members = [
    { id: newId(), name: "Maya", color: "#ff7ab6" },
    { id: newId(), name: "Daniel", color: "#7cc8ff" },
    { id: newId(), name: "Grace", color: "#8ef0a7" },
    { id: newId(), name: "Leo", color: "#ffb547" },
  ];
  for (const m of members) await put("members", m.id, { name: m.name, color: m.color });

  const cps = [
    { id: newId(), name: "Trailhead", eta: now - 5 * H, ...at(0, 0) },
    { id: newId(), name: "Pine Lake", eta: now - 3 * H, ...at(0.012, 0.016) },
    { id: newId(), name: "Ridge Hut", eta: now - 40 * M, ...at(0.024, 0.008) },
    { id: newId(), name: "Summit", eta: now + 90 * M, ...at(0.034, 0.021) },
    { id: newId(), name: "Camp", eta: now + 4 * H, ...at(0.022, 0.032) },
  ];
  for (const c of cps) await put("checkpoints", c.id, { name: c.name, eta: c.eta, lat: c.lat, lng: c.lng });

  const jitter = (i: number) => (Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1 - 0.5) * 0.003;
  const ck = async (m: number, cp: number, late: number, status = "ok", note = "") => {
    const c = cps[cp]!;
    await put("checkins", newId(), {
      member: members[m]!.id,
      checkpoint: c.id,
      status,
      note,
      at: c.eta + late * M,
      lat: c.lat + jitter(m * 7 + cp),
      lng: c.lng + jitter(m * 13 + cp + 3),
    });
  };
  for (let m = 0; m < 4; m++) {
    await ck(m, 0, m * 2);
    await ck(m, 1, 10 + m * 4, "ok", m === 0 ? "Slow on the switchbacks, knee sore" : "");
  }
  await ck(1, 2, -6, "ok", "Hut is warm. Waiting for Maya.");
  await ck(2, 2, -2);
  await ck(3, 2, 4, "ok", "Snow on the north side");
  // Maya's last ping: between Pine Lake and Ridge Hut, not at a checkpoint.
  await put("checkins", newId(), {
    member: members[0]!.id,
    checkpoint: "",
    status: "ok",
    note: "Taking a rest",
    at: now - 95 * M,
    lat: BASE.lat + 0.018,
    lng: BASE.lng + 0.013,
  });
}
