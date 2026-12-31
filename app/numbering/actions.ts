"use server";

import { revalidatePath } from "next/cache";
import { database } from "../catalogue/database";
import { todayInIndia } from "../invoice/model";
import { financialYear, maxSerial } from "./model";

export async function configure(year: number, data: FormData) {
  const current = financialYear(todayInIndia());
  if (![current, current + 1].includes(year)) return { error: "Choose the current or next financial year." };
  const values = ["invoice", "challan"].map(key => String(data.get(key) ?? "").trim());
  if (!values.every((value, index) => /^[1-9]\d*$/.test(value) && Number(value) <= maxSerial(index ? "challan" : "invoice"))) {
    return { error: "Use 1 to 8 digits for invoices and 1 to 5 digits for challans, without leading zeros." };
  }
  const db = database();
  const previous = await db.prepare(`
    SELECT invoice_number, challan_number FROM documents
    WHERE invoice_number LIKE ? OR challan_number LIKE ?
  `).bind(`%/${year}-%`, `%/${year}-%`).all<{ invoice_number: string; challan_number: string }>();
  for (const row of previous.results) {
    const numbers = [row.invoice_number, row.challan_number];
    if (numbers.some((number, i) => number.includes(`/${year}-`) && Number(number.split("/").at(-2)) >= Number(values[i]))) {
      return { error: "A starting number overlaps history. Check the last issued numbers in both registers." };
    }
  }
  try {
    await db.prepare(`
      INSERT INTO number_series (year, series, starting_serial, next_serial)
      VALUES (?, 'invoice', ?, ?), (?, 'challan', ?, ?)
    `).bind(year, Number(values[0]), Number(values[0]), year, Number(values[1]), Number(values[1])).run();
  } catch {
    return { error: "Could not configure this year. Reload to check whether it was already set up." };
  }
  revalidatePath("/numbering");
  revalidatePath("/");
  return { error: "" };
}
