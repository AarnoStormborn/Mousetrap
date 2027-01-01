# Changes

## 2026-12-31

| Action | Decision or result |
| --- | --- |
| Reviewed four Kirti Chemicals PDFs | Identified one reusable tax invoice layout and one delivery challan layout. |
| Compared hosting options | Selected Next.js on Cloudflare for a single operator, with one Worker serving the web app and MCP endpoint. |
| Documented the implementation plan | Recorded the proposed workflows, data model, deployment, cost checks, and launch criteria in [pipeline.md](pipeline.md). |
| Built two blank templates | Added the Next.js invoice and challan pages, shared letterhead, and Letter-size print styles. Reused the KC logo and left signature areas empty. |
| Verified the layouts | Passed TypeScript and production builds. Checked both pages in local Workers preview at desktop and mobile widths. Printed two blanks and four temporary examples in Chromium and inspected each PDF. |
| Deployed to Cloudflare | Uploaded the `mousetrap` Worker with public and preview URLs disabled. A protected hostname and Access policy are pending. |
| Set up D1 | Created the `mousetrap` database and applied the catalogue migration locally and on Cloudflare. Kept sample records in a separate test database. |
| Built inventory and customer management | Added search, editing, archiving, restoration and customer rate overrides. Both pages use the same D1 tables and price lookup. |
| Tested pricing | Verified the two sample rates, default fallback, zero rates, validation, and persistence across reloads and archive cycles in the local Worker. |
| Deployed phase 2 | Updated the private Worker with its D1 binding and verified that all three remote tables are empty. |
| Built the invoice editor | Added customer and item selection, price overrides, automatic totals, revision-checked D1 drafts, and two live previews. |
| Added PDF downloads | Rendered both templates through Browser Run. Embedded fonts and the seller logo. Made challan amounts optional and blank by default. |
| Verified and deployed phase 3 | Tested the sample totals, fractional quantities, zero overrides, saved drafts, mobile layout and multi-page downloads locally. Applied the draft migration and deployed the private Worker with D1 and Browser Run bindings. |
| Added invoice history | Created the private `mousetrap-pdfs` bucket and applied the D1 history migration. Added search, stored PDF viewing and downloads, and duplication into a new draft. |
| Verified and deployed phase 4 | Compared PDF bytes after repeat downloads and catalogue edits in local Workers preview. Verified current pricing on duplicates, mobile layout, and search filters. Deployed the R2 binding and confirmed empty live history. |

## 2027-01-01

| Action | Decision or result |
| --- | --- |
| Implemented MCP | Added 22 Streamable HTTP tools using the official TypeScript SDK. Extracted shared services for catalogue writes, PDF rendering, history search and duplication. |
| Added access controls | Gated the Worker with separate web and agent credentials. Prepared owner-only local credentials and a client handover guide. |
| Verified locally | The SDK client exercised all tools with isolated D1 and R2. Checked stale preview rejection, price changes, PDF equality, login and sign-out. |
| Deployed phase 5 | Installed the authorized Worker secrets and enabled https://mousetrap.aarno.workers.dev with previews disabled. Verified live web access, sign-out, credential separation, 22-tool discovery and read-only searches. |
| Deployed automatic numbering | Added one-time financial year setup, separate invoice and DC counters, draft locking and shared D1 uniqueness checks. Verified concurrent issuance, retries, duplication and April rollover locally. Confirmed the live setup page is available with zero configured series and zero issued documents. |
| Tested and deployed frontend fixes | Exercised sign-in, numbering, catalogue management, saved drafts, invoice and challan downloads, history, duplication and sign-out at 1366×768, 390×844 and 320×568. Checked six pages across ten viewport widths. Fixed mobile overflow, retained unsaved work during navigation, and displayed historical prices on issued drafts. |
| Rebranded the platform | Deployed Mousetrap with a mouse icon on the sign-in page, navigation and browser tabs. Updated the MCP server name and verified that the original seller branding appears in the document templates. |
| Adjusted dropdown spacing | Inset the chevron 12 px on invoice, draft and customer-rate selectors. Verified desktop and phone layouts locally and checked the live invoice page. |
