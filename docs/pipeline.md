# Kirti Chemicals invoice generator

## Phase 1 implementation

- Run `npm run dev` for Next.js or `npm run preview` for the local Cloudflare runtime. The invoice editor is at `/` and the blank delivery challan at `/challan`.
- Both layouts use [the shared template](../app/templates.tsx), bundled KC logo, seller details, and Letter-size print styles.
- The first deployment used a private Worker. Hosted CPU and rendering measurements remain pending.

## Phase 2 implementation

- Use `npm run db:local` to apply the catalogue migration before starting a local preview. The `DB` binding uses local D1 during development. Run `npm run db:remote` to apply pending migrations to Cloudflare.
- Open `/inventory` or `/customers` from the toolbar. Save a record, then select a customer or item in the rate editor. **Use default** removes the override. Archiving keeps the record and its rates available for restoration.
- D1 stores prices in paise and GST percentages in basis points. The shared lookup resolves the saved customer rate first, including zero, then the default rate. The live catalogue starts empty.

## Phase 3 implementation

- Select a customer and add up to 50 items. The editor fills the customer details and resolves the customer rate or default. Enter a one-off rate or clear it to restore the catalogue price. Changing customers clears overrides.
- Save a draft to D1 and reopen it from the dropdown. Each update checks the last saved revision. Drafts store inputs and resolve current catalogue prices when reopened.
- The calculation rounds each line and GST component to the nearest paise, with half paise rounded up. State code 27 uses CGST and SGST. Other state codes use IGST. Missing codes default to CGST and SGST with a visible notice. Confirm these assumptions before live issuance.
- Switch between invoice and challan previews. The challan hides amounts by default. The download endpoint recalculates from D1, checks the preview for changes, and renders the selected template through the Browser Run binding. Failed downloads can be retried.
- Phase 6 added automatic numbers at first PDF generation.

## Phase 4 implementation

- Open `/history` to search by invoice or challan number, customer, GSTIN, PO, item, or date. The date range filters invoice dates. Results show the original total and item quantities, with 20 orders per page.
- The first download saves a snapshot in D1 and a PDF in the private `mousetrap-pdfs` R2 bucket. The `PDF_STORE` binding serves files through the Worker. History starts with new downloads.
- A versioned snapshot identifies each order. Matching invoice and challan downloads share one history row. The priced and unpriced challans have separate files. A change to the order or calculated fields creates a new snapshot.
- The `documents` table holds searchable details and the snapshot. The `document_files` table tracks each variant as pending, ready, or failed. The Worker uses conditional R2 writes to preserve the original PDF. Retries check storage first.
- **Duplicate** saves a separate draft with the same customer, items, quantities, and order details. It clears document numbers and overrides, sets both dates to today in India, and compares the latest rates with the previous prices.

## Phase 5 implementation

- The [handover guide](handover.md) documents the 22 MCP tools, custom client, credentials, and deployment commands.
- The Worker checks the operator password or agent bearer token before routing to Next.js. The MCP endpoint uses stateless Streamable HTTP and shares the catalogue, draft, pricing, document and history services with the web interface.
- The preview ID binds a draft revision to the calculated fields. Generation rejects stale previews and stores the original PDFs through the existing R2 workflow.

## Phase 6 numbering

- The operator sets both starting serials once per financial year on the Numbering page. See [handover](handover.md) for setup and formats.
- A D1 batch registers the draft snapshot, assigns only the requested series number, increments its counter and registers the PDF variant. Unique indexes protect both numbers and the draft association. Web and MCP share the reservation path.
- A first reservation locks the draft. The other document can be added later with its own date and number. Repeated downloads and failed PDF retries reuse the original number. A copy starts a new draft.
- The tax policy, e-invoicing eligibility and live register still require business confirmation.

## 1. Scope

One user can generate a tax invoice, download its PDF, and optionally produce a linked delivery challan. A custom agent can do the same work through MCP. Both interfaces use the same customer records, inventory, calculations, templates, and history.

The first release supports one business and one operator. Inventory is a catalogue of items, units, and prices. Stock movements, payments, and accounting integrations are outside this release.

## 2. Architecture

| Component | Implementation |
| --- | --- |
| Web app | Next.js App Router, React, TypeScript, and Server Actions |
| Deployment | One Cloudflare Worker built with OpenNext and deployed with Wrangler |
| Agent interface | Authenticated Next.js API route at `/api/mcp` using the TypeScript MCP SDK and Streamable HTTP |
| Business logic | Shared server-side TypeScript modules for validation, pricing, calculation, numbering, and document generation |
| Data | One D1 database with versioned SQL migrations |
| Templates | Two versioned HTML/CSS layouts bundled with the application |
| Rendering | Cloudflare Browser Run PDF endpoint using HTML sent by the Worker |
| Files | Private R2 bucket for generated PDFs and approved business assets |
| Access | Worker password login for the operator and separate bearer key for the agent |

The web forms and MCP tools call the same functions directly. Use OpenNext's `getCloudflareContext()` to access D1, Browser Run, and R2 bindings. The Worker uses the Browser Run PDF quick action with embedded fonts and logo.

Use dynamic rendering for private pages and disable shared caching for customer data, previews, and downloads. Keep the application stateless between requests. D1 holds the workflow state, including any unfinished PDF jobs.

## 3. Web experience

| Page | Workflow |
| --- | --- |
| New invoice | Select or add a customer, choose the document type, enter dates and order details, add items and quantities, preview totals, issue, and download. |
| History | Search by invoice number, customer, date, PO, or item. Open the original PDF, retrieve a linked challan, retry failed rendering, or copy an invoice into a new draft. |
| Inventory | Search, add, edit, and archive items. Manage descriptions, HSN codes, units, packaging notes, tax rates, default prices, and customer-specific prices. |

- Customer selection fills the address, GSTIN, state, and state code. Allow editing customer records from the invoice page.
- Default the invoice date to today in Asia/Kolkata. Support multiple PO references, telephone orders, an optional order contact, and separate challan details.
- Show the unit, price source, quantity, line amount, and tax for each item. Recalculate on edits and show the final server-calculated totals before issue.
- Save drafts so the operator can resume work. Copying an invoice creates a fresh draft with current prices and a new date. Highlight price changes before issuance.

## 4. Templates and source examples

The four reference PDFs are in `~/Downloads/kirti-templates/`. Use them as layout and calculation fixtures. Build clean templates without previous customer details, quantities, prices, or document numbers.

| Source | What to reproduce or test |
| --- | --- |
| `Invoice - 1 (6).pdf` | Hindustan Platinum, 2,300 kg of formaldehyde at ₹64/kg, PO 3386/26-27, total ₹173,696 |
| `Invoice.pdf` | Reena Pharmaceutical, same item at ₹22/kg, telephone order, blank customer GSTIN and contact, total ₹59,708 |
| `Invoice - 1.pdf` | Three items, three PO references, mixed HSN coverage, subtotal ₹42,320, and a rounding discrepancy |
| `DC - 1.pdf` | Delivery challan linked to Hindustan Platinum's order, blank amount column, and receiver signature space |

- **Tax invoice** uses the Kirti Chemicals letterhead, customer and order blocks, item description, quantity, rate, billing unit, amount, tax breakdown, total, certification, and signature area.
- **Delivery challan** uses the same business identity, customer, PO, contact, item descriptions, and quantities. Default to a blank amount column. Keep the receiver signature space clear.
- Preserve US Letter dimensions, blue borders, logo, typography, and spacing. Store the seller profile and approved signature separately. Include the signature only under the agreed issuance policy.
- Define shared field schemas for the web controls and MCP inputs. Escape user text and embed trusted fonts and artwork. Keep the renderer independent of public asset URLs.
- Use the same HTML for preview and PDF output. Mark previews as drafts and omit the final number. Wrap long addresses and PO references, repeat table headings across pages, and keep totals and signature together on the final page.
- Version the layouts and business assets. Preserve the exact render input for each issued document so a failed render can be retried after a deployment.

## 5. Pricing and validation

1. Resolve an explicit invoice override, then a saved customer rate, then the item default. Record the price source and override. Require a price before issuing.
2. Calculate quantity × unit rate using decimal arithmetic. Store monetary totals in integer paise and retain exact decimal quantities and rates. Apply the agreed rounding policy at the specified calculation stages.
3. Calculate taxes from the configured treatment and applicable rates. Show the subtotal, each tax component, any rounding adjustment, and grand total. The examples show CGST and SGST at 9% each. Confirm the applicable treatment with the accountant before launch.
4. Validate customer and order fields, required tax details, positive quantities, compatible units, and item availability. Flag packaging mismatches when pack size and count are known.
5. Recheck the draft revision and calculated totals at issuance. If an upstream price or customer change affects the preview, require a fresh review.

The three-item sample shows ₹3,808.50 for each tax component and a final total of ₹49,937. At exactly 9% each, the taxes would be ₹3,808.80 each and the unrounded total ₹49,937.60. Confirm both the tax calculation and final rounding before treating this sample as an expected result.

The Reena sample shows 2,300 kg alongside 230 kg × 8 packs, which implies 1,840 kg. Flag the discrepancy for review. Both single-item samples use invoice number 291/2026-27 for different customers. Verify the live register before initializing the sequence.

## 6. Data model

| D1 records | Contents |
| --- | --- |
| `business_profile`, `settings` | Seller identity, asset versions, tax and rounding policy, numbering configuration |
| `customers` | Name, address, GSTIN, state, state code, contact, active status |
| `items`, `customer_rates` | Item details, billing unit, price, tax, HSN, packaging, customer-specific rate |
| `drafts`, `draft_lines` | Editable inputs, selected template, order details, line items, revision |
| `sequences` | Next serial by document type, financial year, and series |
| `documents` | Document ID, number, linked invoice ID, source draft, immutable snapshot, template version, render status, R2 key |
| `document_lines`, `document_orders` | Historical item and PO references for search |
| `issue_requests`, `audit_events` | Idempotency key, request fingerprint, actor, document IDs, timestamps, and status changes |

Index document number, date, customer, PO, and item references. Preserve historical names and prices in the snapshot. Archive catalogue entries that have been used. Keep issued records and their PDFs available after edits to the catalogue or seller profile.

## 7. Issuance and recovery

1. **Preview.** Resolve the draft and return the calculated breakdown, warnings, revision, and HTML. Preview consumes no number and requires no Browser Run call.
2. **Submit.** Send the reviewed revision and a stable idempotency key. Repeated requests with the same key and inputs return the existing result. Reject reuse of the key with different inputs.
3. **Reserve.** In one D1 batch, claim the draft revision, allocate the next number, save the snapshot and searchable fields, and record the request. Use database uniqueness constraints for the draft, request key, and document number within its type, series, and financial year. Derive the serial inside the transaction. Roll back the entire batch on conflicts.
4. **Render.** Send the frozen HTML to Browser Run, validate the PDF response, and store it under a stable private R2 key. Mark the document ready in D1 after storage succeeds.
5. **Recover.** Show pending or failed documents in history. On retry, check R2 first and reconcile an existing PDF. If missing, render from the same snapshot and number. Use conditional writes to prevent concurrent retries from replacing an existing PDF.
6. **Retrieve.** Serve the stored file through an authenticated download route. Return separate statuses for invoice and challan so a failure in one can be retried independently.

The app reserves one number per requested document type. A later challan uses the original invoice snapshot and a separate DC serial. Both challan variants share that serial.

## 8. MCP interface

Use stateless Streamable HTTP at `/api/mcp`. Keep drafts and issue requests in D1 so the agent can resume across Worker invocations. Define typed input and output schemas and return structured errors with field names and recovery instructions.

| Workflow | Tools |
| --- | --- |
| Templates | `list_templates`, `get_template` |
| Customers | `search_customers`, `get_customer`, `save_customer`, `archive_customer` |
| Inventory | `search_items`, `get_item`, `save_item`, `set_customer_rate`, `archive_item` |
| Drafts | `create_draft`, `get_draft`, `update_draft`, `preview_invoice` |
| Generation | `issue_invoice`, `generate_challan`, `retry_document` |
| History | `search_invoices`, `get_invoice`, `download_pdf`, `copy_to_draft` |

For a request to invoice Hindustan Platinum for 2,300 kg of formaldehyde against PO 3386/26-27, the agent searches for the customer and item, creates a draft, previews the resolved ₹64/kg rate and totals, and issues the reviewed revision if authorized. Ambiguous matches return candidate IDs for clarification.

Return the document ID, number, status, totals, linked challan ID when applicable, and authenticated download URL. The client sends its service credentials when fetching the PDF. A successful MCP issuance appears in web history immediately.

## 9. Access and deployment

- The Worker gates all routes and assets. The web login sets an HttpOnly cookie. The agent key grants access to MCP tools and stored PDF downloads. Preview URLs stay disabled.
- Store WEB_KEY and MCP_KEY as separate Worker secrets. Use the bearer header for MCP and agent downloads. See [handover](handover.md).

- Create D1 and private R2 resources and configure the bindings in Wrangler. Keep credentials out of the repository and client bundle.
- Run migrations and test with isolated development data. Use the OpenNext Workers preview to exercise the production runtime, then deploy the single Worker with Wrangler.
- Track CPU time, render duration, failed documents, and storage usage. Keep invoice contents and credentials out of application logs.
- Schedule database exports and independent copies of PDFs and assets. Test recovery in an isolated environment and reconcile restored sequence counters against the last issued numbers before reopening issuance.

## 10. Cost and capacity

Start on Workers Free. At low volume, the target is US$0/month within the allowances below. Domain registration and any paid services are separate.

| Service | Free allowance to monitor |
| --- | --- |
| Workers | 100,000 requests per day and 10 ms CPU per invocation |
| D1 | 5 GB total storage, 5 million rows read and 100,000 rows written per day |
| R2 Standard | 10 GB-month of storage, subject to operation allowances |
| Browser Run | 10 browser minutes per day |

Measure the largest invoice, history search, and MCP requests on a deployed test Worker. If the Next.js workload exceeds the free CPU limit, move to Workers Paid starting at US$5/month. Check current pricing before deployment.

## 11. Build order and acceptance

| Phase | Completion criteria |
| --- | --- |
| 1. Runtime and templates | Deploy a protected test app. Render both layouts from fixture data and compare against all four PDFs. Measure CPU and browser time. |
| 2. Catalogue and customers | Manage customers, items, and rates. Confirm ₹64/kg and ₹22/kg resolve correctly for the two sample customers. |
| 3. Invoice workflow | Save drafts, preview, issue, and download. Verify tax and rounding rules, multi-page output, linked challans, and recovery from rendering failures. |
| 4. History | Search and copy documents. Verify original PDFs and historical totals survive catalogue and template changes. |
| 5. MCP | Connect the custom client and exercise every tool. Verify identical web and MCP calculations, authenticated downloads, and permission enforcement. |
| 6. Launch | Test simultaneous issuance, duplicate requests, failed writes, and restoration. Confirm the live sequence and business rules before issuing the first invoice. |

## 12. Business decisions before live use

- Confirm the first unused invoice and DC serials for the financial year.
- Decide whether customer prices change only on explicit save or automatically after an invoice. The proposed default is explicit save.
- Confirm required GST fields, applicable tax treatments, HSN requirements, rounding stages, and any additional invoicing obligations with the accountant.
- Choose whether to generate a challan by default, when to include amounts, and whether to apply the approved signature automatically.
- Decide whether to import historical PDFs or start history at launch. Reconcile duplicate numbers before any import.
- Confirm the operator email, hostname, and agent permissions.

## References

- [Next.js on Cloudflare Workers](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/) · [OpenNext bindings](https://opennext.js.org/cloudflare/bindings)
- [D1 transactions and batch execution](https://developers.cloudflare.com/d1/worker-api/d1-database/) · [Browser Run PDF endpoint](https://developers.cloudflare.com/browser-run/quick-actions/pdf-endpoint/)
- [MCP transport](https://developers.cloudflare.com/agents/model-context-protocol/transport/) · [Access service tokens](https://developers.cloudflare.com/cloudflare-one/access-controls/service-credentials/service-tokens/)
- [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) · [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) · [R2 pricing](https://developers.cloudflare.com/r2/pricing/) · [Browser Run pricing](https://developers.cloudflare.com/browser-run/pricing/)
- [CBIC invoice and delivery challan rules](https://cbic-gst.gov.in/gst-invoice-rules.html)
