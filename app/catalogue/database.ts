import type { D1Database } from "@cloudflare/workers-types";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { Catalogue, Customer, CustomerRate, Item } from "./model";

declare global {
  interface CloudflareEnv {
    DB: D1Database;
  }
}

export function database() {
  return getCloudflareContext().env.DB;
}

export async function readCatalogue(): Promise<Catalogue> {
  const db = database();
  const [customers, items, rates] = await db.batch([
    db.prepare("SELECT * FROM customers ORDER BY name COLLATE NOCASE, id"),
    db.prepare("SELECT * FROM items ORDER BY description COLLATE NOCASE, id"),
    db.prepare("SELECT * FROM customer_rates"),
  ]);
  return {
    customers: customers.results as Customer[],
    items: items.results as Item[],
    rates: rates.results as CustomerRate[],
  };
}
