# Learnings

- The same product can have different customer rates. Preserve the applied rate and its source on each issued invoice.
- The samples contain a duplicate number, inconsistent packaging details, and a tax calculation discrepancy. Verify the live register and calculation rules before issuing documents.
- A single operator can submit through the web app and MCP simultaneously. Reserve numbers atomically and reuse the original document on retry.
- Cloudflare's free CPU allowance is the first constraint to test with Next.js. HTML previews conserve Browser Run time for final PDFs.
- Both blank layouts fit one US Letter page. The three-PO example needs a second line in the order block. Letting that block grow keeps the item rows clear of the references.
- Chromium print checks establish layout fidelity. Measuring Browser Run time and Worker CPU requires exercising the hosted rendering path.
- A missing customer rate falls back to the item default. An explicit zero stays zero. Changing the billing unit requires removing customer rates first so a per-kg price cannot silently become a per-litre price.
- The Workers build supports React's streaming renderer for PDF markup. Browser Run can render the embedded assets without fetching a public page.
- Recalculating at download catches catalogue edits made after preview. The three-item fixture totals ₹49,937.60 with per-line paise rounding and 9% each for CGST and SGST.
- Keeping the original customer name, order details and rates in the document snapshot preserves historical search and totals after catalogue edits. The duplicate uses the current catalogue and shows changed prices.
- A draft revision alone cannot detect an inventory price change. The MCP preview ID also covers the calculated fields so generation can reject a stale preview.
- The web app and MCP client can retrieve the same stored PDF bytes through separate authentication methods.
- A document's date determines its financial year. The DC prefix leaves five digits for the serial within the 16-character limit.
- Locking the draft when the first number is reserved lets web and MCP retries reuse the snapshot and keeps the invoice and challan counters independent.
- Issued documents must show their saved rates and totals in the editor as well as the PDF. A later price change exposed a mismatch between the two views.
- A narrow phone needs a compact toolbar and a readable preview. Test the smallest width with all actions present, including Print and Sign out.
- The sign-in page needs access to the platform icon before authentication. The Worker serves that icon separately from the protected document assets.
- Select padding reserves space for the label. Positioning the chevron separately keeps its inset consistent across screen sizes.
