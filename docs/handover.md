# Kirti Chemicals deployment

## Access

- Production web app and `MOUSETRAP_URL` use https://mousetrap.aarno.workers.dev
- Production MCP endpoint uses https://mousetrap.aarno.workers.dev/api/mcp
- Sign in with WEB_KEY from [the local production credentials file](../.private/credentials.json). Configure the custom client with MCP_KEY from the same file. The keys are stored as separate Worker secrets.
- Verified production web login, all five pages, sign-out, MCP discovery and read-only searches. Verified rejection of unauthorized requests. The full generation and download tests used isolated local data.
- The web app uses a password. The agent uses a separate bearer token with access to all 22 MCP tools. Keep these credentials private.
- Local preview uses `.dev.vars`. Run `npm ci`, `npm run db:local`, then `npm run preview` on Node 24. Open http://localhost:8787 and use the local WEB_KEY. Local D1 and R2 are separate from Cloudflare.
- The production keys are in `.private/credentials.json` with owner-only permissions. The Worker expects WEB_KEY and MCP_KEY as Cloudflare secrets. Never commit either credentials file.

## Custom agent

Use Streamable HTTP at `/api/mcp`. Send `Authorization: Bearer <MCP_KEY>` on every request, including PDF downloads. Use the official TypeScript SDK in the client.

```ts
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const origin = process.env.MOUSETRAP_URL!;
const headers = { Authorization: `Bearer ${process.env.MCP_KEY}` };
const client = new Client({ name: "kirti-agent", version: "1.0.0" });
await client.connect(new StreamableHTTPClientTransport(
  new URL("/api/mcp", origin), { requestInit: { headers } },
));
const tools = await client.listTools();
const result = await client.callTool({ name: "search_invoices", arguments: { query: "formaldehyde" } });
await client.close();
```

Read `structuredContent` and check `isError` on each tool call. Use `listTools` for the exact input schemas. The server is stateless between calls. Draft IDs and revisions persist in D1.

## Numbering

- Sign in to [Numbering](https://mousetrap.aarno.workers.dev/numbering). For each financial year, enter the first unused serial from each register as digits only. Check the formatted previews before confirming. Both starts are saved together once per year. Configure the next year in advance or after April 1.
- The document date selects the financial year. Invoices use `serial/YYYY-YY` and challans use `DC/serial/YYYY-YY`. The respective limits are eight and five serial digits.
- First PDF generation reserves the number and locks the draft. The other document can be generated from that same draft later. Generating either challan variant uses the same DC number. A retry reuses the original reservation, including after a rendering failure. Use history to duplicate an order for new numbers.
- The agent cannot configure the series or supply a number. `issue_invoice` and `generate_challan` return the allocated number. If a series is missing, configure it in the web app and retry the same draft.

## Workflow

1. Use `search_customers` and `search_items` to select IDs. Resolve ambiguous matches before writing. Use `save_customer` or `save_item` with an existing ID to edit. Rates and tax inputs are decimal strings in rupees and percent. Returned catalogue rates are paise and tax rates are basis points.
2. Call `set_customer_rate` with customerId, itemId and rate. A null rate restores the default. Use `archive_customer` or `archive_item` with archived=false to restore a record.
3. Call `create_draft` with customerId, purchaseOrder and lines such as `[{ "itemId": "...", "quantity": "2300" }]`. Save the returned id and revision. Use `update_draft` with draftId, revision and changes. A lines update replaces the list.
4. Call `preview_invoice` with draftId and revision. Review the returned fields and totalPaise. Pass the same draftId, revision and previewId to `issue_invoice` and `generate_challan`. A changed price or draft invalidates the preview. The challan hides amounts unless showAmounts is true.
5. Use `search_invoices` and `get_invoice` for stored history. Pass documentId and variant to `download_pdf`. Fetch the returned downloadUrl with the same bearer header or request includeBase64. Variants are invoice, challan and priced-challan. Use `retry_document` for a failed render.
6. Use `copy_to_draft` with documentId to create a new draft with current prices, today's dates and blank numbers. Review the copy before generating PDFs.

## Operations

- Worker `mousetrap` binds D1 `mousetrap` as DB, R2 `mousetrap-pdfs` as PDF_STORE and Browser Run as BROWSER. Use `npm run typecheck`, `npm run db:remote` for pending migrations, then `npm run deploy`. Keep preview URLs disabled.
- Store a copy of the keys in your password manager. Rotate either credential with `wrangler secret put WEB_KEY` or `wrangler secret put MCP_KEY` and update the corresponding client. A web key change invalidates existing sessions.
- Confirm the live register, GST treatment and rounding before issuing business invoices. History starts with the first generated PDF.
