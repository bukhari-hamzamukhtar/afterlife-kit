import { newId } from "@afterlife/kit";
import type { Json } from "@afterlife/kit";

type Put = (c: string, id: string, f: Record<string, Json>) => Promise<void>;

const NAMES = ["Areeba", "Hassan", "Fatima", "Usman", "Zainab", "Ali Raza", "Mahnoor", "Saad", "Hira", "Omar"];

/** A believable class with three weeks of history, so judges can try the app instantly. */
export async function loadSample(put: Put) {
  const nine = newId();
  const ten = newId();
  await put("batches", nine, { name: "Class 9 · Maths" });
  await put("batches", ten, { name: "Class 10 · Physics" });
  const ids: string[] = [];
  for (let i = 0; i < NAMES.length; i++) {
    const id = newId();
    ids.push(id);
    await put("students", id, { name: NAMES[i]!, batch: i < 6 ? nine : ten, phone: "", fee: i < 6 ? 3000 : 3500 });
  }
  const today = new Date();
  for (let d = 1; d <= 18; d++) {
    const day = new Date(today);
    day.setDate(today.getDate() - d);
    if (day.getDay() === 0) continue;
    const key = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
    for (let i = 0; i < ids.length; i++) {
      const r = (i * 7 + d * 13) % 10;
      const status = r < 7 ? "present" : r < 9 ? "late" : "absent";
      await put("attendance", `${key}_${ids[i]}`, { student: ids[i]!, date: key, status });
    }
  }
  const month = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
  for (let i = 0; i < ids.length; i += 2) {
    await put("fees", `${month}_${ids[i]}`, { student: ids[i]!, month, paid: true, amount: i < 6 ? 3000 : 3500, at: Date.now() });
  }
}
