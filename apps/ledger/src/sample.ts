import { newId } from "@afterlife/kit";
import type { Json } from "@afterlife/kit";

type Put = (c: string, id: string, f: Record<string, Json>) => Promise<void>;

/** A small corner shop's last two weeks, so judges can try the app instantly. */
export async function loadSample(put: Put, shopName = "Moonlight Corner Store", now = Date.now()) {
  await put("settings", "shop", { name: shopName, currency: "$" });
  const people: [string, string, [number, "credit" | "payment", string][]][] = [
    ["Maya Brooks", "+15550100101", [[48, "credit", "Bread, eggs, coffee"], [20, "payment", ""], [17, "credit", "Milk, apples"]]],
    ["Daniel Reyes", "+15550100102", [[62, "credit", "Weekly groceries"], [62, "payment", "Cleared"]]],
    ["Grace Okafor", "+15550100103", [[95, "credit", "Rice, oil, spices"], [40, "payment", ""], [12, "credit", "Sugar"]]],
    ["Flat 4 (Sam)", "", [[21, "credit", "Biscuits, tea"], [8, "credit", "Soap"]]],
    ["Leo the Tailor", "+15550100105", [[33, "credit", "Soda crate"], [40, "payment", "Paid extra"]]],
  ];
  const DAY = 86400000;
  for (const [pi, [name, phone, entries]] of people.entries()) {
    const id = newId();
    await put("customers", id, { name, phone, createdAt: now - 20 * DAY });
    for (const [ei, [amount, kind, note]] of entries.entries()) {
      await put("entries", newId(), { customer: id, kind, amount, note, at: now - (14 - ei * 4 - pi) * DAY });
    }
  }
}
