import type { NextApiRequest, NextApiResponse } from "next";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { z } from "zod";
import { database, readCatalogue } from "../../app/catalogue/database";
import { resolveRate } from "../../app/catalogue/model";
import * as catalogue from "../../app/catalogue/service";
import { newDraft, todayInIndia, type Draft } from "../../app/invoice/model";
import { saveDraft } from "../../app/invoice/actions";
import { copyToDraft } from "../../app/history/copy";
import { findDocument, numberedSnapshot, prepareDocument, registerDocument, variants, type Variant } from "../../app/history/documents";
import { getPDF } from "../../app/history/render";
import { searchHistory, pageSize } from "../../app/history/search";

declare global {
  interface CloudflareEnv {
    MCP_KEY: string;
  }
}

const id = z.string().min(1).max(36);
const documentId = z.string().regex(/^[a-f0-9]{64}$/);
const date = z.iso.date();
const decimal = z.string().regex(/^\d{1,10}(\.\d{1,2})?$/);
const search = z.object({
  query: z.string().max(160).default(""), archived: z.boolean().default(false),
  page: z.number().int().min(1).max(10000).default(1),
}).strict();
const draftFields = z.object({
  customerId: id, invoiceDate: date,
  challanDate: date,
  purchaseOrder: z.string().max(120), orderedBy: z.string().max(80),
  lines: z.array(z.object({
    itemId: id, quantity: z.string().regex(/^\d{1,9}(\.\d{1,6})?$/),
    override: z.union([decimal, z.literal("")]).default(""),
  }).strict()).min(1).max(50),
}).partial().strict();
const reference = z.object({ draftId: id, revision: z.number().int().positive() }).strict();
const file = z.object({ documentId, variant: z.enum(variants).default("invoice") }).strict();

async function loadDraft(ref: z.infer<typeof reference>) {
  const payload = await database().prepare("SELECT payload FROM drafts WHERE id=? AND revision=?")
    .bind(ref.draftId, ref.revision).first<string>("payload");
  if (!payload) throw new Error("Draft missing or revision changed. Call get_draft.");
  return JSON.parse(payload) as Draft;
}

function form(fields: Record<string, unknown>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, String(value ?? ""));
  return data;
}

function serverFor(origin: string) {
  const server = new McpServer({ name: "kirti-chemicals", version: "1.0.0" });
  function tool<T extends z.ZodObject>(name: string, description: string, schema: T,
    execute: (args: z.output<T>) => Promise<object>, readOnly = false) {
    server.registerTool(name, { description, inputSchema: schema as z.ZodObject, annotations: { readOnlyHint: readOnly } },
      async args => {
        let value: object;
        try {
          value = await execute(args as z.output<T>);
        } catch (error) {
          value = { error: error instanceof Error && !error.message.includes("D1_")
            ? error.message : "Request failed. Check the record and try again." };
        }
        return {
          content: [{ type: "text" as const, text: JSON.stringify(value) }],
          structuredContent: { ...value }, isError: "error" in value,
        };
      });
  }

  const templates = [
    { kind: "invoice", title: "Tax invoice", version: 1 },
    { kind: "challan", title: "Delivery challan", version: 1, showAmounts: false },
  ];
  tool("list_templates", "List available Kirti Chemicals layouts.", z.object({}), async () => ({ templates }), true);
  tool("get_template", "Get a template and the draft fields it uses.", z.object({ kind: z.enum(["invoice","challan"]) }),
    async ({ kind }) => ({ ...templates.find(t => t.kind === kind), fields: newDraft(todayInIndia()) }), true);

  for (const section of ["customers", "items"] as const) {
    const singular = section === "customers" ? "customer" : "item";
    tool("search_" + section, "Find records by name, GSTIN, description, HSN or unit. Returns IDs and rates in paise.",
      search, async ({ query, archived, page }) => {
        const rows = (await readCatalogue())[section].filter(row => Boolean(row.archived) === archived &&
          Object.values(row).join(" ").toLowerCase().includes(query.toLowerCase()));
        return { records: rows.slice((page - 1) * 20, page * 20), hasMore: rows.length > page * 20 };
      }, true);
    tool("get_" + singular, "Read a record and its saved customer rates in paise.", z.object({ id }), async ({ id }) => {
      const data = await readCatalogue();
      const record = data[section].find(row => row.id === id);
      if (!record) return { error: "Record not found." };
      return { record, rates: data.rates.filter(r => (section === "items" ? r.item_id : r.customer_id) === id) };
    }, true);
    tool("archive_" + singular, "Archive a record, or restore it with archived=false.",
      z.object({ id, archived: z.boolean().default(true) }), async args =>
        catalogue.setArchived(section === "items" ? "inventory" : "customers", args.id, args.archived));
  }
  tool("save_customer", "Create or update a customer. Supply id for edits. Omitted fields are preserved.",
    z.object({ id: id.optional(), name: z.string().min(1).max(160).optional(), address: z.string().max(500).optional(),
      gstin: z.string().max(15).optional(), state: z.string().max(160).optional(), state_code: z.string().max(2).optional(),
      contact: z.string().max(160).optional() }).strict(), async ({ id, ...fields }) => {
      const current = id && (await readCatalogue()).customers.find(c => c.id === id);
      return catalogue.saveCustomer(id ?? "", form({ name:"", address:"", gstin:"", state:"", state_code:"", contact:"",
        ...(current || {}), ...fields }));
    });
  tool("save_item", "Create or edit inventory. On creation provide description, unit, rate in rupees and tax in percent as decimal strings.",
    z.object({ id: id.optional(), description: z.string().max(160).optional(), unit: z.string().max(24).optional(),
      hsn: z.string().max(8).optional(), packaging: z.string().max(500).optional(), rate: decimal.optional(), tax: decimal.optional() }).strict(),
    async ({ id, ...fields }) => {
      const current = id && (await readCatalogue()).items.find(i => i.id === id);
      return catalogue.saveItem(id ?? "", form({ description:"", unit:"", hsn:"", packaging:"",
        ...(current ? { ...current, rate: current.rate_paise / 100, tax: current.tax_bps / 100 } : {}), ...fields }));
    });
  tool("set_customer_rate", "Set a customer rate in rupees as a decimal string, or null to restore the default.",
    z.object({ customerId: id, itemId: id, rate: decimal.nullable() }), async ({ customerId, itemId, rate }) => {
      const data = await readCatalogue();
      const item = data.items.find(i => i.id === itemId && !i.archived);
      if (!item || !data.customers.some(c => c.id === customerId && !c.archived)) return { error: "Active customer and item required." };
      const saved = await catalogue.setCustomerRate(customerId, itemId, item.unit, rate);
      if ("error" in saved) return saved;
      return { customerId, itemId, ...resolveRate(item, customerId, (await readCatalogue()).rates) };
    });

  tool("create_draft", "Create a draft. Use customerId, lines[{itemId,quantity,override?}] with decimal strings. Dates default to today in India.",
    draftFields, async fields => {
      const customer = (await readCatalogue()).customers.find(c => c.id === fields.customerId);
      return saveDraft({ ...newDraft(todayInIndia()), orderedBy: customer?.contact ?? "", ...fields }, "", 0);
    });
  tool("get_draft", "Get the latest saved draft and revision.", z.object({ draftId: id }), async ({ draftId }) => {
    const row = await database().prepare(`SELECT revision,payload,invoice_number,challan_number
      FROM drafts LEFT JOIN documents ON documents.draft_id=drafts.id WHERE drafts.id=?`).bind(draftId)
      .first<{ revision: number; payload: string; invoice_number: string | null; challan_number: string | null }>();
    return row ? { id: draftId, revision: row.revision, draft: { ...JSON.parse(row.payload), invoiceNumber: row.invoice_number ?? "", challanNumber: row.challan_number ?? "" } } : { error: "Draft not found." };
  }, true);
  tool("update_draft", "Patch a draft at its expected revision. Supplying lines replaces the entire list.",
    reference.extend({ changes: draftFields }), async ({ changes, ...ref }) => {
      const draft = await loadDraft(ref);
      if (changes.customerId && changes.customerId !== draft.customerId && !changes.lines) {
        draft.lines = draft.lines.map(line => ({ ...line, override: "" }));
      }
      return saveDraft({ ...draft, ...changes }, ref.draftId, ref.revision);
    });
  async function preview(ref: z.infer<typeof reference>) {
    const prepared = await prepareDocument(ref.draftId, ref.revision);
    return { prepared, previewId: prepared.id };
  }
  tool("preview_invoice", "Review the current prices and totals. Use the returned previewId to generate PDFs.",
    reference, async ref => {
      const { prepared, previewId } = await preview(ref);
      return { ...ref, fields: prepared.snapshot.fields, previewId, totalPaise: prepared.total, priceSources: prepared.snapshot.priceSources };
    }, true);
  const generate = reference.extend({ previewId: documentId });
  const url = (documentId: string, variant: Variant) => `${origin}/api/pdf?id=${documentId}&variant=${variant}`;
  async function issue(ref: z.infer<typeof generate>, variant: Variant) {
    const { prepared, previewId } = await preview(ref);
    if (ref.previewId !== previewId) return { error: "Preview changed. Run preview_invoice again." };
    const { id, snapshot } = await registerDocument(ref.draftId, ref.revision, prepared, variant);
    const number = variant === "invoice" ? snapshot.draft.invoiceNumber : snapshot.draft.challanNumber;
    try {
      await getPDF(id, variant, snapshot, true);
    } catch {
      return { error: "Rendering failed. Use retry_document.", documentId: id, variant };
    }
    return { documentId: id, number, variant, status: "ready", totalPaise: prepared.total,
      fields: snapshot.fields, downloadUrl: url(id, variant) };
  }
  tool("issue_invoice", "Generate and store a numbered invoice PDF from a reviewed draft. The invoice serial is assigned automatically.", generate,
    async ref => issue(ref, "invoice"));
  tool("generate_challan", "Generate a numbered delivery challan from the same preview. Amounts are hidden by default.",
    generate.extend({ showAmounts: z.boolean().default(false) }), async ref => issue(ref, ref.showAmounts ? "priced-challan" : "challan"));
  tool("retry_document", "Retry a failed render with the saved snapshot.", file, async ({ documentId, variant }) => {
    const row = await findDocument(documentId, variant);
    if (!row) return { error: "File not found." };
    const bytes = await getPDF(documentId, variant, row.snapshot, row.status !== "ready");
    return bytes ? { status: "ready", downloadUrl: url(documentId, variant) } : { error: "File unavailable." };
  });
  tool("search_invoices", "Search history by number, customer, PO, item or date. Date filters are inclusive.",
    z.object({ query: z.string().max(160).default(""), from: date.optional(), to: date.optional(),
      page: z.number().int().min(1).max(10000).default(1) }),
    async ({ query, from, to, page }) => {
      const rows = await searchHistory(query.trim(), from ?? "", to ?? "", page);
      return { invoices: rows.slice(0, pageSize).map(({ id, files, items, ...row }) =>
        ({ documentId: id, ...row, files: JSON.parse(files), items: JSON.parse(items) })), hasMore: rows.length > pageSize };
    }, true);
  tool("get_invoice", "Read the original customer, items, rates, totals and file statuses.", z.object({ documentId }),
    async ({ documentId }) => {
      const row = await database().prepare("SELECT snapshot,invoice_number,challan_number FROM documents WHERE id=?")
        .bind(documentId).first<{ snapshot: string; invoice_number: string; challan_number: string }>();
      if (!row) return { error: "Document not found." };
      const files = await database().prepare("SELECT variant,status FROM document_files WHERE document_id=?").bind(documentId).all();
      return { documentId, ...numberedSnapshot(row), files: files.results };
    }, true);
  tool("download_pdf", "Get the stored PDF URL. GET with the same Bearer token. Set includeBase64 for the bytes in the tool result.",
    file.extend({ includeBase64: z.boolean().default(false) }), async ({ documentId, variant, includeBase64 }) => {
      const row = await findDocument(documentId, variant);
      if (row?.status !== "ready") return { error: "File not ready." };
      const bytes = await getPDF(documentId, variant, row.snapshot, false);
      if (!bytes) return { error: "Stored file unavailable." };
      return { documentId, variant, downloadUrl: url(documentId, variant), size: bytes.length,
        ...(includeBase64 ? { base64: bytes.toString("base64") } : {}) };
    }, true);
  tool("copy_to_draft", "Duplicate a past invoice with fresh dates, blank numbers and current catalogue prices.",
    z.object({ documentId }), async ({ documentId }) => (await copyToDraft(documentId)) ?? { error: "Document not found." });
  return server;
}

export default async function mcp(req: NextApiRequest, res: NextApiResponse) {
  const key = getCloudflareContext().env.MCP_KEY;
  res.setHeader("Cache-Control", "private, no-store");
  if (!key || req.headers.authorization !== `Bearer ${key}`) return res.status(401).end();
  if (req.method !== "POST") return res.status(405).end();
  const origin = String(req.headers["x-mousetrap-origin"] || `http://${req.headers.host}`);
  const server = serverFor(origin);
  const transport = new WebStandardStreamableHTTPServerTransport({ enableJsonResponse: true });
  await server.connect(transport);
  try {
    const headers = new Headers();
    for (const name of ["accept", "content-type", "mcp-protocol-version"]) {
      const value = req.headers[name];
      if (typeof value === "string") headers.set(name, value);
    }
    const response = await transport.handleRequest(new Request(origin + "/api/mcp", {
      method: "POST", headers, body: JSON.stringify(req.body),
    }));
    res.status(response.status);
    response.headers.forEach((value, name) => res.setHeader(name, value));
    res.end(await response.text());
  } finally {
    await server.close();
  }
}
