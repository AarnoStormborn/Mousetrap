import type { ReactNode } from "react";

export type DocumentKind = "invoice" | "challan";

type Line = {
  description: string;
  quantity: string;
  rate?: string;
  per?: string;
  amount?: string;
};

export type Fields = {
  customer?: string;
  address?: string;
  city?: string;
  gstin?: string;
  state?: string;
  stateCode?: string;
  invoiceNumber?: string;
  invoiceDate?: string;
  challanNumber?: string;
  challanDate?: string;
  purchaseOrder?: string;
  orderedBy?: string;
  lines?: Line[];
  subtotal?: string;
  cgst?: string;
  sgst?: string;
  igst?: string;
  taxLabel?: string;
  showAmounts?: boolean;
  total?: string;
};

function Letterhead({ kind, logo }: { kind: DocumentKind; logo: string }) {
  return (
    <header className="letterhead">
      <img src={logo} alt="KC" />
      <h1>{kind === "invoice" ? "TAX INVOICE" : "DELIVERY CHALLAN"}</h1>
      <div className="phone">
        <b>Mobile: 98212 26464<br />98200 77103</b>
      </div>
      <div className="jurisdiction"><b>Subject to Mumbai Jurisdiction</b></div>
      <div className="company">KIRTI CHEMICALS</div>
      <div className="trade">
        <b>MANUFACTURERS OF: METALLIC SALTS, DYES &amp; CHEMICALS<br />
          DEALERS IN: ACIDS, CHEMICALS, LAB EQUIPMENTS &amp; GENERAL MERCHANTS</b>
      </div>
      <div className="office">
        <span>Regd. Off.: B-1203, Kukreja Palace, V.B. Lane Extn., Garodia Nagar, Ghatkopar E, Mumbai – 400 075</span>
      </div>
    </header>
  );
}

function Field({ label, children }: { label?: string; children?: ReactNode }) {
  return (
    <div className="field">
      {label && <span>{label}</span>}
      <span className="value">{children}</span>
    </div>
  );
}

function InvoiceDetails({ fields }: { fields: Fields }) {
  return (
    <div className="invoice-details">
      <div>
        <Field label="M/s.">{fields.customer}</Field>
        <Field>{fields.address}</Field>
        {!fields.address && <Field>{fields.city}</Field>}
        <Field label="GSTIN No.">{fields.gstin}</Field>
        <div className="state">
          <span>State: <b>{fields.state}</b></span>
          <span>State Code: <b>{fields.stateCode}</b></span>
        </div>
      </div>
      <div>
        <Field label="Invoice No.">{fields.invoiceNumber}</Field>
        <Field label="Date">{fields.invoiceDate}</Field>
        <Field label="Challan No.">{fields.challanNumber}</Field>
        <Field label="Date">{fields.challanDate}</Field>
        <Field label="PO No.">{fields.purchaseOrder}</Field>
        <Field label="Order By">{fields.orderedBy}</Field>
      </div>
    </div>
  );
}

function ChallanDetails({ fields }: { fields: Fields }) {
  return (
    <div className="challan-details">
      <div className="reference">
        <Field label="Challan No.">{fields.challanNumber}</Field>
        <Field label="Date">{fields.challanDate}</Field>
      </div>
      <Field label="M/s.">{fields.customer}</Field>
      <Field>{fields.address} {fields.city}</Field>
      <div className="reference order">
        <Field label="PO NO.">{fields.purchaseOrder}</Field>
        <b>{fields.orderedBy}</b>
      </div>
      <div className="receipt">Please receive the following goods in good order and condition</div>
    </div>
  );
}

function Totals({ fields }: { fields: Fields }) {
  return (
    <div className="totals">
      <span>Total</span><span>{fields.subtotal}</span>
      {fields.igst ? (
        <><span>IGST{fields.taxLabel}</span><span>{fields.igst}</span></>
      ) : (
        <>
          <span>CGST{fields.taxLabel}</span><span>{fields.cgst}</span>
          <span>SGST{fields.taxLabel}</span><span>{fields.sgst}</span>
        </>
      )}
      <span>Grand Total</span><span><b>{fields.total}</b></span>
    </div>
  );
}

function Items({ kind, fields, last }: { kind: DocumentKind; fields: Fields; last: boolean }) {
  const invoice = kind === "invoice";
  const columns = invoice
    ? ["Description", "Quantity", "Rate", "Per", "Amount"]
    : ["Description", "Quantity", "Amount"];

  return (
    <section className="items" aria-label="Items">
      <div className="columns">
        {columns.map(column => <div key={column}><span>{column}</span></div>)}
      </div>
      <div className="rules" aria-hidden="true">
        {columns.map(column => <div key={column} />)}
      </div>
      {fields.lines?.map((line, index) => (
        <div className="line" key={index}>
          <span>{line.description}</span>
          <span>{line.quantity}</span>
          {invoice && <><span>{line.rate}</span><span>{line.per}</span></>}
          <span>{invoice || fields.showAmounts ? line.amount : ""}</span>
        </div>
      ))}
      {last && invoice && (
        <>
          <div className="rupees"><span>Rs = {fields.total}</span></div>
          <Totals fields={fields} />
        </>
      )}
      {last && <div className="seller-tax"><b>GSTIN 27AACPK1881H1ZQ</b></div>}
    </section>
  );
}

// Reserve the bottom of the last sheet for the tax summary and signatures.
function paginate(kind: DocumentKind, fields: Fields) {
  const pages: Line[][] = [[]];
  const invoice = kind === "invoice";
  const width = invoice ? 24 : 36;
  const count = (text: string | undefined, size: number) =>
    (text ?? "").split("\n").reduce((sum, part) => sum + Math.max(1, Math.ceil(part.length / size)), 0);
  const extra = Math.max(0, count(fields.address, invoice ? 36 : 65) - 2)
    + count(fields.customer, invoice ? 36 : 65) - 1
    + count(fields.purchaseOrder, 20) - 1
    + count(fields.orderedBy, 20) - 1;
  let remaining = Math.max(0, (invoice ? 9 : 12) - extra);
  for (const line of fields.lines ?? []) {
    const parts = line.description.split("\n").flatMap(text => {
      const rows: string[] = [];
      while (text.length > width) {
        const breakAt = text.lastIndexOf(" ", width);
        const end = breakAt > 0 ? breakAt : width;
        rows.push(text.slice(0, end));
        text = text.slice(end).trimStart();
      }
      return [...rows, text];
    });
    const height = Math.max(parts.length, Math.ceil(line.quantity.length / 9), Math.ceil((line.per?.length ?? 0) / 9));
    if (height > remaining && height <= 15 && pages[pages.length - 1].length) remaining = 0;
    let first = true;
    while (parts.length) {
      if (!remaining) {
        pages.push([]);
        remaining = 15;
      }
      const rows = parts.splice(0, remaining);
      pages[pages.length - 1].push({
        ...(first ? line : { quantity: "" }), description: rows.join("\n"),
      });
      const used = first ? Math.max(rows.length, height - parts.length) : rows.length;
      remaining = Math.max(0, remaining - used);
      first = false;
    }
  }
  return pages;
}

export function DocumentTemplate({ kind, fields = {}, logo = "/kirti.jpg" }: {
  kind: DocumentKind; fields?: Fields; logo?: string;
}) {
  const invoice = kind === "invoice";
  const pages = paginate(kind, fields);
  return pages.map((lines, index) => {
    const last = index === pages.length - 1;
    return (
      <article className={`paper ${kind}`} key={index}>
        <Letterhead kind={kind} logo={logo} />
        {pages.length > 1 && <div className="page-number"><span>Page {index + 1} of {pages.length}</span></div>}
        {index > 0 ? (
          <div className="continuation"><span>{fields.customer} · {invoice ? fields.invoiceNumber : fields.challanNumber}</span></div>
        ) : invoice ? <InvoiceDetails fields={fields} /> : <ChallanDetails fields={fields} />}
        <Items kind={kind} fields={{ ...fields, lines }} last={last} />
        <footer>
          {last && <>
            {invoice && <span className="certification">Certified that the particulars given above are true &amp; correct</span>}
            <span className="signed-for">For <b>KIRTI CHEMICALS</b></span>
            {!invoice && <span className="receiver">Receiver’s Signature</span>}
            <span className="proprietor">Proprietor/Manager</span>
          </>}
        </footer>
      </article>
    );
  });
}
