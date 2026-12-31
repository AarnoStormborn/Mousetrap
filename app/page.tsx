import { numberedSnapshot } from "./history/documents";
import { connection } from "next/server";
import { Toolbar } from "./workspace";
import { database, readCatalogue } from "./catalogue/database";
import { InvoiceEditor } from "./invoice/editor";
import { todayInIndia, type SavedDraft } from "./invoice/model";

export default async function InvoicePage({ searchParams }: { searchParams: Promise<{ draft?: string }> }) {
  await connection();
  const [catalogue, drafts, params, series] = await Promise.all([
    readCatalogue(),
    database().prepare(`
      SELECT drafts.id, revision, payload, issued.snapshot, issued.invoice_number, issued.challan_number, json_extract(original.snapshot, '$.fields.lines') AS original
      FROM drafts LEFT JOIN documents original ON original.id=drafts.source_id
      LEFT JOIN documents issued ON issued.draft_id=drafts.id
      ORDER BY updated_at DESC
    `).all<{ id: string; revision: number; payload: string; original: string | null; snapshot: string; invoice_number: string; challan_number: string }>(),
    searchParams,
    database().prepare("SELECT DISTINCT year FROM number_series").all<{ year: number }>(),
  ]);
  const saved: SavedDraft[] = drafts.results.map(({ id, revision, payload, original, ...row }) => ({
    issued: row.snapshot ? numberedSnapshot(row).fields : undefined,
    id, revision, draft: JSON.parse(payload),
    previousRates: original ? JSON.parse(original).map((line: { rate: string }) => line.rate) : undefined,
  }));
  const initial = saved.find(row => row.id === params.draft);
  return (
    <>
      <Toolbar current="invoice" />
      <InvoiceEditor key={initial?.id} catalogue={catalogue} saved={saved} years={series.results.map(row => row.year)} today={todayInIndia()} initial={initial} />
    </>
  );
}
