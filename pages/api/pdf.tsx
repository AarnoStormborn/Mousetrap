import type { NextApiRequest, NextApiResponse } from "next";
import { getPDF } from "../../app/history/render";
import { findDocument, prepareDocument, registerDocument, validFile, type Snapshot, type Variant } from "../../app/history/documents";

async function sendFile(
  res: NextApiResponse, id: string, variant: Variant, snapshot: Snapshot,
  mode: "inline" | "attachment", generate: boolean,
) {
  try {
    const bytes = await getPDF(id, variant, snapshot, generate);
    if (!bytes) return res.status(404).json({ error: "The stored PDF is unavailable." });
    const number = variant === "invoice" ? snapshot.draft.invoiceNumber : snapshot.draft.challanNumber;
    const name = [variant, number.replace(/[^a-z0-9-]/gi, "-")].filter(Boolean).join("-");
    res.setHeader("X-Invoice-Number", snapshot.draft.invoiceNumber);
    res.setHeader("X-Challan-Number", snapshot.draft.challanNumber);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `${mode}; filename="${name}.pdf"`);
    return res.send(bytes);
  } catch {
    return res.status(503).json({ error: "PDF unavailable. Try the download again." });
  }
}

export default async function pdf(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method === "GET" || (req.method === "POST" && req.query.id)) {
    const { id, variant } = req.query;
    if (typeof id !== "string" || !validFile(id, variant)) {
      return res.status(400).json({ error: "Invalid document reference." });
    }
    const file = await findDocument(id, variant);
    if (!file) return res.status(404).json({ error: "Document not found." });
    const retry = req.method === "POST" && file.status !== "ready";
    return sendFile(res, id, variant, file.snapshot, req.query.view === "1" ? "inline" : "attachment", retry);
  }
  if (req.method !== "POST" || !req.headers["content-type"]?.startsWith("application/json")) {
    return res.status(405).json({ error: "Send a JSON POST request." });
  }
  const { draftId, revision, kind, reviewed, showAmounts } = req.body ?? {};
  if (typeof draftId !== "string" || !Number.isSafeInteger(revision) || revision < 1 ||
      (kind !== "invoice" && kind !== "challan") || typeof showAmounts !== "boolean") {
    return res.status(400).json({ error: "Save the draft before generating a PDF." });
  }
  try {
    const prepared = await prepareDocument(draftId, revision);
    if (JSON.stringify(prepared.snapshot.fields) !== reviewed) {
      return res.status(409).json({ error: "The draft or prices changed. Reload and review before generating." });
    }
    const variant = kind === "challan" && showAmounts ? "priced-challan" : kind;
    const { id, snapshot } = await registerDocument(draftId, revision, prepared, variant);
    return sendFile(res, id, variant, snapshot, "attachment", true);
  } catch (error) {
    return res.status(409).json({ error: error instanceof Error ? error.message : "Could not generate the document." });
  }
}
