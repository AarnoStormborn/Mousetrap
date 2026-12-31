import Link from "next/link";
import { connection } from "next/server";
import { searchHistory, pageSize, type Row } from "./search";
import { money } from "../catalogue/model";
import { Toolbar } from "../workspace";
import { duplicate } from "./actions";
import { variants, type Variant, type Status } from "./documents";
import "./history.css";

type Search = { q?: string; from?: string; to?: string; page?: string };
const labels = {
  invoice: "Invoice", challan: "Challan", "priced-challan": "Challan with amounts",
};

function Files({ row }: { row: Row }) {
  const files = JSON.parse(row.files) as Partial<Record<Variant, Status>>;
  return (
    <div className="history-files">
      {variants.map(variant => {
        const status = files[variant];
        if (!status) return null;
        const url = `/api/pdf?id=${row.id}&variant=${variant}`;
        return (
          <div key={variant}>
            <strong>{labels[variant]}</strong>
            {status === "ready" ? (
              <>
                <a href={`${url}&view=1`} target="_blank" rel="noopener">View</a>
                <a href={url} download>Download</a>
              </>
            ) : (
              <form action={url} method="post">
                <button type="submit">Retry download</button>
              </form>
            )}
          </div>
        );
      })}
      {Object.values(files).includes("ready") && (
        <form action={duplicate}>
          <input type="hidden" name="id" value={row.id} />
          <button type="submit">Duplicate</button>
        </form>
      )}
    </div>
  );
}

export default async function History({ searchParams }: { searchParams: Promise<Search> }) {
  await connection();
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 160) : "";
  const date = (value?: string) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
  const from = date(params.from);
  const to = date(params.to);
  const page = Number.isSafeInteger(Number(params.page)) ? Math.max(1, Number(params.page)) : 1;
  const results = await searchHistory(query, from, to, page);

  function pageUrl(index: number) {
    return "/history?" + new URLSearchParams({ q: query, from, to, page: String(index) });
  }

  return (
    <>
      <Toolbar current="history" />
      <main className="history">
        <h1>Invoice history</h1>
        <form className="history-search" action="/history">
          <label>Search
            <input name="q" type="search" defaultValue={query} maxLength={160} placeholder="Number, customer, PO or item" />
          </label>
          <label>From<input type="date" name="from" defaultValue={from} /></label>
          <label>To<input type="date" name="to" defaultValue={to} /></label>
          <button type="submit">Search</button>
          {(query || from || to) && <Link href="/history">Clear</Link>}
        </form>
        <section className="history-list" aria-label="Generated documents">
          {!results.length && <p>{query || from || to ? "No matching invoices." : "Downloaded invoices and challans will appear here."}</p>}
          {results.slice(0, pageSize).map(row => {
            const lines = JSON.parse(row.items) as { description: string; quantity: string }[];
            return (
              <article key={row.id}>
                <div>
                  <h2>{row.invoice_number || row.challan_number || "Unnumbered invoice"}</h2>
                  {row.invoice_number && row.challan_number && <small>{row.challan_number}</small>}
                  <time dateTime={row.invoice_date}>{row.invoice_date.split("-").reverse().join("-")}</time>
                </div>
                <div>
                  <strong>{row.customer_name}</strong>
                  {row.purchase_order && <small>PO {row.purchase_order}</small>}
                  <details>
                    <summary>{lines.length} {lines.length === 1 ? "item" : "items"}</summary>
                    {lines.map((line, index) => (
                      <small key={index}>{line.description.split("\n")[0]} · {line.quantity}</small>
                    ))}
                  </details>
                </div>
                <strong className="history-total">{money(row.total_paise)}</strong>
                <Files row={row} />
              </article>
            );
          })}
        </section>
        {(page > 1 || results.length > pageSize) && (
          <nav aria-label="History pages">
            {page > 1 && <Link href={pageUrl(page - 1)}>Previous</Link>}
            <span>Page {page}</span>
            {results.length > pageSize && <Link href={pageUrl(page + 1)}>Next</Link>}
          </nav>
        )}
      </main>
    </>
  );
}
