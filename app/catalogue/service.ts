import { database } from "./database";
import { hundredths } from "./model";

type Result = { id: string } | { error: string };

class InvalidInput extends Error {}

function field(data: FormData, name: string, limit = 160) {
  const value = data.get(name);
  if (typeof value !== "string" || value.trim().length > limit) {
    throw new InvalidInput("Check the field lengths and try again.");
  }
  return value.trim();
}

function parseAmount(value: string, label: string) {
  const amount = hundredths(value);
  if (amount === null) {
    throw new InvalidInput(`${label} must be a non-negative number with up to two decimal places.`);
  }
  return amount;
}

async function write(id: string, operation: () => Promise<number>): Promise<Result> {
  try {
    if (await operation() !== 1) {
      return { error: "This record has changed. Reload the page and try again." };
    }
    return { id };
  } catch (error) {
    if (error instanceof InvalidInput) return { error: error.message };
    if (error instanceof Error && error.message.includes("customers.gstin")) {
      return { error: "Another customer already uses this GSTIN." };
    }
    return { error: "Could not save the changes. Please try again." };
  }
}

export async function saveCustomer(id: string, data: FormData) {
  const key = id || crypto.randomUUID();
  return write(key, async () => {
    const name = field(data, "name");
    const gstin = field(data, "gstin", 15).toUpperCase();
    const code = field(data, "state_code", 2);
    if (!name) throw new InvalidInput("Enter a customer name.");
    if (gstin && !/^\d{2}[A-Z0-9]{13}$/.test(gstin)) {
      throw new InvalidInput("Enter a 15-character GSTIN starting with the state code.");
    }
    if (code && !/^\d{2}$/.test(code)) throw new InvalidInput("Use a two-digit state code.");
    if (gstin && code && !gstin.startsWith(code)) {
      throw new InvalidInput("The GSTIN and state code must match.");
    }
    const sql = id
      ? "UPDATE customers SET name=?, address=?, gstin=?, state=?, state_code=?, contact=? WHERE id=? AND archived=0"
      : "INSERT INTO customers (name,address,gstin,state,state_code,contact,id) VALUES (?,?,?,?,?,?,?)";
    const result = await database().prepare(sql).bind(
      name, field(data, "address", 500), gstin, field(data, "state"), code, field(data, "contact"), key,
    ).run();
    return result.meta.changes;
  });
}

export async function saveItem(id: string, data: FormData) {
  const key = id || crypto.randomUUID();
  return write(key, async () => {
    const description = field(data, "description");
    const unit = field(data, "unit", 24);
    const hsn = field(data, "hsn", 8);
    const tax = parseAmount(field(data, "tax"), "GST");
    const rate = parseAmount(field(data, "rate"), "Default rate");
    if (!description || !unit) throw new InvalidInput("Enter a description and billing unit.");
    if (hsn && !/^\d{4}(?:\d{2}){0,2}$/.test(hsn)) {
      throw new InvalidInput("Use a 4, 6 or 8 digit HSN code.");
    }
    if (tax > 10000) throw new InvalidInput("GST cannot exceed 100%.");
    const sql = id
      ? `UPDATE items SET description=?,unit=?,hsn=?,packaging=?,tax_bps=?,rate_paise=?
         WHERE id=? AND archived=0 AND (unit=?2 OR NOT EXISTS (
           SELECT 1 FROM customer_rates WHERE item_id=items.id
         ))`
      : "INSERT INTO items (description,unit,hsn,packaging,tax_bps,rate_paise,id) VALUES (?,?,?,?,?,?,?)";
    const result = await database().prepare(sql).bind(
      description, unit, hsn, field(data, "packaging", 500), tax, rate, key,
    ).run();
    if (id && !result.meta.changes) {
      const current = await database().prepare("SELECT unit FROM items WHERE id=? AND archived=0")
        .bind(id).first<string>("unit");
      if (current && current !== unit) {
        throw new InvalidInput("Remove customer rates before changing the billing unit.");
      }
    }
    return result.meta.changes;
  });
}

export async function setArchived(section: string, id: string, archived: boolean) {
  return write(id, async () => {
    const sql = section === "customers"
      ? "UPDATE customers SET archived=? WHERE id=?"
      : "UPDATE items SET archived=? WHERE id=?";
    const result = await database().prepare(sql).bind(archived ? 1 : 0, id).run();
    return result.meta.changes;
  });
}

export async function setCustomerRate(customer: string, item: string, unit: string, value: string | null) {
  return write(item, async () => {
    const db = database();
    const statement = value === null
      ? db.prepare("DELETE FROM customer_rates WHERE customer_id=? AND item_id=?").bind(customer, item)
      : db.prepare(`
          INSERT INTO customer_rates (customer_id, item_id, rate_paise)
          SELECT c.id, i.id, ? FROM customers c, items i
          WHERE c.id=? AND i.id=? AND i.unit=? AND c.archived=0 AND i.archived=0
          ON CONFLICT(customer_id, item_id) DO UPDATE SET rate_paise=excluded.rate_paise
        `).bind(parseAmount(value, "Customer rate"), customer, item, unit);
    return (await statement.run()).meta.changes;
  });
}
