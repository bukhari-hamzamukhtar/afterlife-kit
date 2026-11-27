import { newId } from "@afterlife/kit";
import type { Json } from "@afterlife/kit";

type Put = (c: string, id: string, f: Record<string, Json>) => Promise<void>;

/** A small shop's last two weeks, so judges can try the app instantly. */
export async function loadSample(put: Put) {
  await put("settings", "shop", { name: "Bismillah General Store", currency: "Rs" });
  const people: [string, string, [number, "credit" | "payment", string][]][] = [
    ["Bilal Ahmed", "03001234567", [[1850, "credit", "Atta 10kg, ghee"], [500, "payment", ""], [640, "credit", "Milk, eggs, bread"]]],
    ["Ayesha Khan", "03111234567", [[2200, "credit", "Monthly groceries"], [2200, "payment", "Cleared"]]],
    ["Rashid Bhai", "03211234567", [[3400, "credit", "Rice 5kg, daal, oil"], [1000, "payment", ""], [450, "credit", "Sugar 2kg"]]],
    ["Nadia (Flat 4)", "", [[780, "credit", "Biscuits, tea"], [300, "credit", "Soap"]]],
    ["Imran Tailor", "03331234567", [[1200, "credit", "Cold drinks crate"], [1500, "payment", "Paid extra"]]],
  ];
  const DAY = 86400000;
  for (const [pi, [name, phone, entries]] of people.entries()) {
    const id = newId();
    await put("customers", id, { name, phone, createdAt: Date.now() - 20 * DAY });
    for (const [ei, [amount, kind, note]] of entries.entries()) {
      await put("entries", newId(), { customer: id, kind, amount, note, at: Date.now() - (14 - ei * 4 - pi) * DAY });
    }
  }
}
