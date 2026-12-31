"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { money, resolveRate, type Catalogue } from "../catalogue/model";
import { DocumentTemplate, type DocumentKind } from "../templates";
import { financialYear, yearLabel } from "../numbering/model";
import { saveDraft } from "./actions";
import { calculate, documentFields, newDraft, type Draft, type SavedDraft } from "./model";
import "./editor.css";

const draftKey = "mousetrap:unsaved-draft";

type Props = { catalogue: Catalogue; saved: SavedDraft[]; years: number[]; today: string; initial?: SavedDraft };

function TaxSummary({ result }: { result: ReturnType<typeof calculate> }) {
  return (
    <dl className="summary">
      <dt>Subtotal</dt><dd>{money(result.subtotal)}</dd>
      {result.interstate ? (
        <><dt>IGST</dt><dd>{money(result.tax)}</dd></>
      ) : (
        <>
          <dt>CGST</dt><dd>{money(result.tax)}</dd>
          <dt>SGST</dt><dd>{money(result.tax)}</dd>
        </>
      )}
      <dt>Grand total</dt><dd>{money(result.total)}</dd>
    </dl>
  );
}

export function InvoiceEditor({ catalogue, saved, years, today, initial }: Props) {
  const [drafts, setDrafts] = useState(saved);
  const [id, setId] = useState(initial?.id ?? "");
  const [draft, setDraft] = useState(() => initial?.draft ?? newDraft(today));
  const [kind, setKind] = useState<DocumentKind>("invoice");
  const [message, setMessage] = useState(initial ? "Duplicate saved as a new draft. Review current rates. Numbers are assigned when you generate each PDF." : "");
  const [busy, setBusy] = useState("");
  const [dirty, setDirty] = useState(false);
  const [enlarged, setEnlarged] = useState(false);
  const current = drafts.find(row => row.id === id);
  const customers = catalogue.customers.filter(row => !row.archived);
  const items = catalogue.items.filter(row => !row.archived);
  const result = calculate(draft, catalogue);
  const issued = current?.issued;
  const fields = issued ?? documentFields({ ...draft, showAmounts: false }, result);
  const reviewed = { ...fields, invoiceNumber: "", challanNumber: "", showAmounts: false };

  const year = financialYear(kind === "invoice" ? draft.invoiceDate : draft.challanDate);
  const needsSetup = !years.includes(year) && !(kind === "invoice" ? fields.invoiceNumber : fields.challanNumber);

  useEffect(() => {
    try {
      const pending = JSON.parse(sessionStorage.getItem(draftKey) ?? "null");
      if (!pending || (initial && pending.id !== initial.id)) return;
      const row = saved.find(item => item.id === pending.id);
      if (pending.id && (!row || row.issued || row.revision !== pending.revision)) {
        sessionStorage.removeItem(draftKey);
        return;
      }
      setId(pending.id);
      setDraft(pending.draft);
      setDirty(true);
      setMessage("Unsaved changes restored.");
    } catch {
      // The editor still works when browser storage is unavailable.
    }
  }, [initial, saved]);

  function remember(value: Draft | null) {
    try {
      if (value) sessionStorage.setItem(draftKey, JSON.stringify({ id, revision: current?.revision, draft: value }));
      else sessionStorage.removeItem(draftKey);
    } catch {
      // Saving to D1 remains available.
    }
  }

  function update(change: Partial<Draft>) {
    const next = { ...draft, ...change };
    setDraft(next);
    remember(next);
    setMessage("");
    setDirty(true);
  }

  function openDraft(key: string) {
    if (dirty && !window.confirm("Discard unsaved changes?")) return;
    remember(null);
    setId(key);
    setDraft(drafts.find(row => row.id === key)?.draft ?? newDraft(today));
    setKind("invoice");
    setDirty(false);
    setMessage("");
  }

  async function save() {
    setBusy("save");
    try {
      const row = await saveDraft(draft, id, current?.revision ?? 0);
      if ("error" in row) { setMessage(row.error); return; }
      setDrafts([row, ...drafts.filter(item => item.id !== row.id)]);
      remember(null);
      setId(row.id);
      setDirty(false);
      setMessage("Draft saved.");
      return row;
    } catch {
      setMessage("Could not save the draft. Try again.");
    } finally {
      setBusy("");
    }
  }

  async function download() {
    setBusy("download");
    setMessage("");
    try {
      const row = dirty || !current ? await save() : current;
      if (!row) return;
      setBusy("download");
      const response = await fetch("/api/pdf", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ draftId: row.id, revision: row.revision, kind, reviewed: JSON.stringify(reviewed), showAmounts: !!draft.showAmounts }),
      });
      if (!response.ok) {
        const error = await response.json();
        return setMessage(error.error);
      }
      const issued = { ...fields, invoiceNumber: response.headers.get("X-Invoice-Number") ?? "",
        challanNumber: response.headers.get("X-Challan-Number") ?? "" };
      setDrafts(rows => rows.map(value => value.id === row.id ? { ...value, issued } : value));
      setMessage("Document saved in history.");
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = response.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] ?? `${kind}.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch {
      setMessage("Could not download the PDF. Try again.");
    } finally {
      setBusy("");
    }
  }

  function textField(name: "purchaseOrder" | "orderedBy", label: string, max: number) {
    return (
      <label>{label}
        <input maxLength={max} value={draft[name]} onChange={event => update({ [name]: event.target.value })} />
      </label>
    );
  }

  return (
    <main className="generator">
      <div className="draft-bar">
        <h1>New invoice</h1>
        <select aria-label="Saved drafts" value={id} disabled={!!busy} onChange={event => openDraft(event.target.value)}>
          <option value="">New draft</option>
          {drafts.map(row => (
            <option key={row.id} value={row.id}>
              {row.issued?.invoiceNumber || row.issued?.challanNumber || row.draft.invoiceDate} · {customers.find(c => c.id === row.draft.customerId)?.name || "Draft"}
            </option>
          ))}
        </select>
        <button className="secondary" disabled={!!busy || !dirty || !!current?.issued} onClick={save}>
          {busy === "save" ? "Saving…" : "Save draft"}
        </button>
      </div>
      <div className="generator-grid">
        <fieldset className="entry" disabled={!!busy || !!current?.issued}>
          <div className="section-heading">
            <h2>Customer</h2>
            <Link href="/customers">Manage customers</Link>
          </div>
          <select aria-label="Customer" value={draft.customerId} onChange={event => {
            const customer = customers.find(row => row.id === event.target.value);
            update({
              customerId: event.target.value, orderedBy: customer?.contact ?? "",
              lines: draft.lines.map(line => ({ ...line, override: "" })),
            });
          }}>
            <option value="">Select a customer</option>
            {draft.customerId && !result.customer && <option value={draft.customerId} disabled>Archived customer · choose another</option>}
            {customers.map(row => <option key={row.id} value={row.id}>{[row.name, row.gstin].filter(Boolean).join(" · ")}</option>)}
          </select>
          {issued ? <p>{[issued.customer, issued.address, issued.state, issued.gstin].filter(Boolean).join(" · ")}</p> : result.customer && <p>{[result.customer.address, result.customer.state, result.customer.gstin].filter(Boolean).join(" · ")}</p>}
          <div className="details">
            <label>Invoice no.<input readOnly value={fields.invoiceNumber || "Automatic"} /></label>
            <label>Invoice date<input type="date" value={draft.invoiceDate} onChange={event => update({ invoiceDate: event.target.value })} /></label>
            <label>Challan no.<input readOnly value={fields.challanNumber || "Automatic"} /></label>
            <label>Challan date<input type="date" value={draft.challanDate} onChange={event => update({ challanDate: event.target.value })} /></label>
            {textField("purchaseOrder", "PO references", 120)}
            {textField("orderedBy", "Order contact", 80)}
          </div>
          <div className="section-heading">
            <h2>Items</h2>
            <Link href="/inventory">Manage inventory</Link>
          </div>
          {draft.lines.map((line, index) => {
            const item = items.find(row => row.id === line.itemId);
            const price = item && resolveRate(item, draft.customerId, catalogue.rates);
            const calculated = result.lines[index];
            const original = issued?.lines?.[index];
            const previous = !dirty && current?.previousRates?.[index];
            function change(values: Partial<typeof line>) {
              update({ lines: draft.lines.map((row, i) => i === index ? { ...row, ...values } : row) });
            }
            return (
              <div className="item-row" key={index}>
                <div className="item-choice">
                  <select aria-label={`Item ${index + 1}`} value={line.itemId}
                    onChange={event => change({ itemId: event.target.value, override: "" })}>
                    <option value="">Select an item</option>
                    {line.itemId && !item && <option value={line.itemId} disabled>Archived item · choose another</option>}
                    {items.map(row => <option key={row.id} value={row.id}>{row.description} ({row.unit})</option>)}
                  </select>
                  {draft.lines.length > 1 && <button className="remove" aria-label={`Remove item ${index + 1}`}
                    onClick={() => update({ lines: draft.lines.filter((_, i) => i !== index) })}>×</button>}
                </div>
                <div className="line-details">
                  <label>Qty {item && `(${item.unit})`}
                    <input inputMode="decimal" maxLength={16} value={line.quantity}
                      onChange={event => change({ quantity: event.target.value })} />
                  </label>
                  <label>Rate (₹)
                    <input inputMode="decimal" maxLength={13} value={original?.rate ?? line.override}
                      placeholder={price ? String(price.paise / 100) : "—"}
                      onChange={event => change({ override: event.target.value })} />
                  </label>
                  <div className="line-total">Amount<strong>{original ? money(Math.round(Number(original.amount) * 100)) : calculated ? money(calculated.amount) : "—"}</strong></div>
                </div>
                {!issued && item && <p>{calculated?.source ?? price?.source} · GST {item.tax_bps / 100}%
                  {previous && calculated && Number(previous) !== calculated.rate / 100 && <strong> · Previously ₹{previous}</strong>}
                  {line.override && <button className="reset" onClick={() => change({ override: "" })}>Reset rate</button>}
                </p>}
              </div>
            );
          })}
          <button className="secondary" disabled={draft.lines.length >= 50}
            onClick={() => update({ lines: [...draft.lines, { itemId: "", quantity: "1", override: "" }] })}>+ Add item</button>
          {current?.issued ? <p>Issued document · Original total ₹{fields.total}. Duplicate it from history to make changes.</p> : <TaxSummary result={result} />}
          {!issued && result.customer && !fields.stateCode && <p>No state code on file. Using CGST and SGST.</p>}
        </fieldset>
        <section className="document">
          <div className="preview-tools">
            <div className="switch">
              <button aria-pressed={kind === "invoice"} onClick={() => setKind("invoice")} disabled={!!busy}>Invoice</button>
              <button aria-pressed={kind === "challan"} onClick={() => setKind("challan")} disabled={!!busy}>Challan</button>
            </div>
            <button disabled={!!busy || needsSetup || (!current?.issued && !!result.error)} onClick={download}>
              {busy === "download" ? "Rendering…" : `Download ${kind} PDF`}
            </button>
          </div>
          {kind === "challan" && (
            <label className="amount-option">
              <input type="checkbox" checked={!!draft.showAmounts} disabled={!!busy}
                onChange={event => setDraft({ ...draft, showAmounts: event.target.checked })} />
              Show amounts on challan
            </label>
          )}
          <div role="status">
            {message || (!current?.issued && result.error)}
            {needsSetup && Number.isFinite(year) && <p><Link href="/numbering">Set starting numbers for FY {yearLabel(year)}</Link> before generating PDFs.</p>}
          </div>
          <button type="button" className="preview-size" aria-pressed={enlarged}
            onClick={() => setEnlarged(!enlarged)}>
            {enlarged ? "Fit to screen" : "Enlarge preview"}
          </button>
          <div className={enlarged ? "preview enlarged" : "preview"}>
            <DocumentTemplate kind={kind} fields={{ ...fields, showAmounts: draft.showAmounts }} />
          </div>
        </section>
      </div>
    </main>
  );
}
