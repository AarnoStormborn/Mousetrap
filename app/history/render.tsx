import { renderToReadableStream } from "react-dom/server.edge";
import type { BrowserRun } from "@cloudflare/workers-types";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { DocumentTemplate } from "../templates";
import {
  readFile, storeFile, updateStatus,
  type Snapshot, type Variant,
} from "../history/documents";

declare global {
  interface CloudflareEnv {
    BROWSER: BrowserRun;
  }
}

async function assets() {
  const { ASSETS } = getCloudflareContext().env;
  async function asset(path: string) {
    if (!ASSETS && process.env.NODE_ENV === "development") {
      const { readFile } = await import("node:fs/promises");
      return new Response(await readFile(`public${path}`));
    }
    if (!ASSETS) throw new Error("Missing assets binding");
    const response = await ASSETS.fetch(`https://assets.local${path}`);
    if (!response.ok) throw new Error("Template asset unavailable");
    return response;
  }
  const [style, logo, regular, bold] = await Promise.all([
    asset("/templates.css"), asset("/kirti.jpg"),
    asset("/fonts/carlito-latin-400-normal.woff2"), asset("/fonts/carlito-latin-700-normal.woff2"),
  ]);
  const encode = async (response: Response) => Buffer.from(await response.arrayBuffer()).toString("base64");
  const css = (await style.text())
    .replace("/fonts/carlito-latin-400-normal.woff2", `data:font/woff2;base64,${await encode(regular)}`)
    .replace("/fonts/carlito-latin-700-normal.woff2", `data:font/woff2;base64,${await encode(bold)}`);
  return { css, logo: `data:image/jpeg;base64,${await encode(logo)}` };
}

async function render(snapshot: Snapshot, variant: Variant) {
  const { css, logo } = await assets();
  const kind = variant === "invoice" ? "invoice" : "challan";
  const fields = { ...snapshot.fields, showAmounts: variant === "priced-challan" };
  const stream = await renderToReadableStream(<DocumentTemplate kind={kind} fields={fields} logo={logo} />);
  const markup = await new Response(stream).text();
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    @page { size: letter; margin: 0 }
    * { box-sizing: border-box }
    body { margin: 0 }
    ${css}
  </style></head><body>${markup}</body></html>`;
  const response = await getCloudflareContext().env.BROWSER.quickAction("pdf", {
    html, pdfOptions: { format: "letter", printBackground: true, preferCSSPageSize: true },
  });
  if (!response.ok) throw new Error("Rendering failed");
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.subarray(0, 5).toString() !== "%PDF-") throw new Error("Invalid PDF");
  return bytes;
}

export async function getPDF(id: string, variant: Variant, snapshot: Snapshot, generate: boolean) {
  try {
    let bytes = await readFile(id, variant);
    if (!bytes && generate) bytes = await storeFile(id, variant, await render(snapshot, variant));
    if (generate && bytes) await updateStatus(id, variant, "ready");
    return bytes;
  } catch (error) {
    if (generate) await updateStatus(id, variant, "failed").catch(() => {});
    throw error;
  }
}
