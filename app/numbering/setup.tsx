"use client";

import { useActionState, useState } from "react";
import { configure } from "./actions";
import { serialLabel, yearLabel } from "./model";

export function Setup({ year }: { year: number }) {
  const [state, action, pending] = useActionState(async (_: { error: string }, data: FormData) =>
    configure(year, data), { error: "" });
  const [invoice, setInvoice] = useState("");
  const [challan, setChallan] = useState("");
  return (
    <form action={action} onSubmit={event => {
      if (!window.confirm(`Start FY ${yearLabel(year)} at ${serialLabel("invoice", Number(invoice), year)} and ${serialLabel("challan", Number(challan), year)}? These starting numbers can only be set once.`)) {
        event.preventDefault();
      }
    }}>
      <label>First available invoice serial
        <input name="invoice" inputMode="numeric" pattern="[1-9][0-9]{0,7}" required maxLength={8}
          value={invoice} onChange={e => setInvoice(e.target.value)} />
        <small>{serialLabel("invoice", Number(invoice) || 1, year)}</small>
      </label>
      <label>First available challan serial
        <input name="challan" inputMode="numeric" pattern="[1-9][0-9]{0,4}" required maxLength={5}
          value={challan} onChange={e => setChallan(e.target.value)} />
        <small>{serialLabel("challan", Number(challan) || 1, year)}</small>
      </label>
      <button disabled={pending}>{pending ? "Saving…" : "Confirm starting numbers"}</button>
      <div role="status">{state.error}</div>
    </form>
  );
}
