import type { R2Bucket } from "@cloudflare/workers-types";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { financialYear, maxSerial, yearLabel } from "../numbering/model";
import { database, readCatalogue } from "../catalogue/database";
import { calculate, documentFields, type Draft } from "../invoice/model";
import type { Fields } from "../templates";

declare global {
  interface CloudflareEnv {
    PDF_STORE: R2Bucket;
  }
}

export const variants = ["invoice", "challan", "priced-challan"] as const;
export type Variant = typeof variants[number];
export type Status = "pending" | "ready" | "failed";
export type Snapshot = { version: number; draft: Draft; fields: Fields; priceSources?: string[] };

export function validFile(id: unknown, variant: unknown): variant is Variant {
  return typeof id === "string" && /^[a-f0-9]{64}$/.test(id)
    && variants.some(value => value === variant);
}

type Stored = { snapshot: string; invoice_number: string; challan_number: string };

export function numberedSnapshot(row: Stored): Snapshot {
  const snapshot = JSON.parse(row.snapshot) as Snapshot;
  const numbers = { invoiceNumber: row.invoice_number, challanNumber: row.challan_number };
  return { ...snapshot, draft: { ...snapshot.draft, ...numbers }, fields: { ...snapshot.fields, ...numbers } };
}

export async function prepareDocument(draftId: string, revision: number) {
  const row = await database().prepare(`
    SELECT drafts.payload, documents.id, snapshot, total_paise
    FROM drafts LEFT JOIN documents ON documents.draft_id=drafts.id
    WHERE drafts.id=? AND revision=?
  `).bind(draftId, revision).first<{ payload: string; id: string | null; snapshot: string; total_paise: number }>();
  if (!row) throw new Error("Draft missing or revision changed. Reload the draft.");
  if (row.id) {
    const snapshot = JSON.parse(row.snapshot) as Snapshot;
    return { id: row.id, snapshot, total: row.total_paise };
  }
  const draft = JSON.parse(row.payload) as Draft;
  const input = { ...draft, invoiceNumber: "", challanNumber: "", showAmounts: false };
  const calculation = calculate(input, await readCatalogue());
  if (calculation.error) throw new Error(calculation.error);
  const fields = documentFields(input, calculation);
  const snapshot = { version: 1, draft: input, fields, priceSources: calculation.lines.map(line => line!.source) };
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify([draftId, revision, snapshot])));
  return { id: Buffer.from(hash).toString("hex"), snapshot, total: calculation.total };
}

export async function registerDocument(
  draftId: string, revision: number, prepared: Awaited<ReturnType<typeof prepareDocument>>, variant: Variant,
) {
  const { id, snapshot, total } = prepared;
  const { draft, fields } = snapshot;
  const invoice = variant === "invoice";
  const series = invoice ? "invoice" : "challan";
  const year = financialYear(invoice ? draft.invoiceDate : draft.challanDate);
  const column = invoice ? "invoice_number" : "challan_number";
  const search = [
    draft.invoiceDate, draft.challanDate, fields.invoiceDate, fields.challanDate,
    fields.customer, fields.gstin, draft.purchaseOrder, ...fields.lines!.map(line => line.description),
  ].join(" ").toLowerCase();
  const db = database();
  // The counter advances only when this batch assigns a previously blank number.
  // A stale draft or an unconfigured series fails the batch before any file is registered.
  try {
    await db.batch([
      db.prepare(`INSERT INTO documents
        (id, draft_id, invoice_number, invoice_date, customer_name, purchase_order, total_paise, search_text, snapshot, created_at)
        SELECT ?, id, '', ?, ?, ?, ?, ?, ?, ? FROM drafts WHERE id=? AND revision=?
        ON CONFLICT(draft_id) DO NOTHING`)
        .bind(id, draft.invoiceDate, fields.customer, draft.purchaseOrder, total, search, JSON.stringify(snapshot), Date.now(), draftId, revision),
      db.prepare(`UPDATE documents SET ${column}=(
        SELECT ? || next_serial || '/' || ? FROM number_series
        WHERE year=? AND series=? AND next_serial <= ?
        AND NOT EXISTS (SELECT 1 FROM documents WHERE ${column} = ? || next_serial || '/' || ?)
      ) WHERE id=? AND ${column}=''`)
        .bind(invoice ? "" : "DC/", yearLabel(year), year, series, maxSerial(series), invoice ? "" : "DC/", yearLabel(year), id),
      db.prepare("UPDATE number_series SET next_serial=next_serial+1 WHERE year=? AND series=? AND changes()=1")
        .bind(year, series),
      db.prepare(`INSERT INTO document_files (document_id, variant, status) VALUES (?, ?, 'pending')
        ON CONFLICT(document_id, variant) DO NOTHING`).bind(id, variant),
    ]);
  } catch (error) {
    const message = String(error);
    if (message.includes("NOT NULL") || message.includes("UNIQUE")) {
      throw new Error(`Check Numbering for FY ${yearLabel(year)}. The series is missing, exhausted or the number is already used.`);
    }
    if (message.includes("FOREIGN KEY")) throw new Error("The draft changed elsewhere. Reload it before generating.");
    throw new Error("Could not reserve a number. Retry the same draft.");
  }
  const file = await findDocument(id, variant);
  if (!file) throw new Error("Could not retrieve the document. Retry the same draft.");
  return { id, snapshot: file.snapshot };
}

export async function findDocument(id: string, variant: Variant) {
  const row = await database().prepare(`
    SELECT d.snapshot, d.invoice_number, d.challan_number, f.status FROM documents d JOIN document_files f ON f.document_id=d.id
    WHERE d.id=? AND f.variant=?`).bind(id, variant).first<Stored & { status: Status }>();
  return row && { snapshot: numberedSnapshot(row), status: row.status };
}

export async function readFile(id: string, variant: Variant) {
  const object = await getCloudflareContext().env.PDF_STORE.get(`documents/${id}/${variant}.pdf`);
  return object && Buffer.from(await object.arrayBuffer());
}

export async function storeFile(id: string, variant: Variant, bytes: Buffer<ArrayBuffer>) {
  const object = await getCloudflareContext().env.PDF_STORE.put(`documents/${id}/${variant}.pdf`, bytes, {
    onlyIf: { etagDoesNotMatch: "*" },
    httpMetadata: { contentType: "application/pdf" },
  });
  // A concurrent request may have already stored the original.
  const original = object ? bytes : await readFile(id, variant);
  if (!original) throw new Error("Missing stored PDF");
  return original;
}

export async function updateStatus(id: string, variant: Variant, status: "ready" | "failed") {
  await database().prepare(`UPDATE document_files SET status=?
    WHERE document_id=? AND variant=? AND status<>'ready'`).bind(status, id, variant).run();
}
