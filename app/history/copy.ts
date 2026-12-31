import { database } from "../catalogue/database";
import { todayInIndia, type Draft } from "../invoice/model";
import type { Snapshot } from "./documents";

export async function copyToDraft(id: string) {
  const db = database();
  const payload = await db.prepare("SELECT snapshot FROM documents WHERE id=? AND EXISTS (SELECT 1 FROM document_files WHERE document_id=? AND status='ready')")
    .bind(id, id).first<string>("snapshot");
  if (!payload) return;
  const { draft } = JSON.parse(payload) as Snapshot;
  const date = todayInIndia();
  const copy: Draft = {
    ...draft, invoiceNumber: "", challanNumber: "", invoiceDate: date, challanDate: date,
    lines: draft.lines.map(line => ({ ...line, override: "" })),
  };
  const key = crypto.randomUUID();
  await db.prepare("INSERT INTO drafts (id, payload, updated_at, source_id) VALUES (?, ?, ?, ?)")
    .bind(key, JSON.stringify(copy), Date.now(), id).run();
  return { id: key, revision: 1, draft: copy };
}
