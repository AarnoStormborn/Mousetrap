"use server";

import { database } from "../catalogue/database";
import { validDraft, type Draft, type SavedDraft } from "./model";

export async function saveDraft(draft: Draft, id: string, revision: number): Promise<SavedDraft | { error: string }> {
  if (!validDraft(draft)) return { error: "Check the document dates and fields before saving." };
  if (draft.invoiceNumber || draft.challanNumber) return { error: "Numbers are assigned automatically." };
  const key = id || crypto.randomUUID();
  const sql = id
    ? `UPDATE drafts SET payload=?, updated_at=?, revision=revision+1 WHERE id=? AND revision=?
       AND NOT EXISTS (SELECT 1 FROM documents WHERE draft_id=drafts.id)`
    : "INSERT INTO drafts (payload,updated_at,id) VALUES (?,?,?)";
  const values = [JSON.stringify(draft), Date.now(), key];
  const result = await database().prepare(sql).bind(...values, ...(id ? [revision] : [])).run();
  if (!result.meta.changes) return { error: "This draft was issued or changed elsewhere. Reload it before saving." };
  return { id: key, revision: revision + 1, draft } satisfies SavedDraft;
}
