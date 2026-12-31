"use client";

import { useState, useTransition, type FormEvent } from "react";
import { saveCustomer, saveItem, setArchived, setCustomerRate } from "./actions";
import { money, resolveRate, type Catalogue, type Customer, type Item, type Section } from "./model";

type Props = { section: Section; catalogue: Catalogue };

function CustomerFields({ customer }: { customer?: Customer }) {
  return (
    <>
      <label className="wide">Customer name
        <input name="name" required maxLength={160} defaultValue={customer?.name} />
      </label>
      <label className="wide">Address
        <textarea name="address" rows={2} maxLength={500} defaultValue={customer?.address} />
      </label>
      <label>State
        <input name="state" maxLength={160} defaultValue={customer?.state} />
      </label>
      <label>State code
        <input name="state_code" inputMode="numeric" pattern="[0-9]{2}" maxLength={2} defaultValue={customer?.state_code} />
      </label>
      <label>GSTIN
        <input name="gstin" maxLength={15} defaultValue={customer?.gstin} />
      </label>
      <label>Order contact
        <input name="contact" maxLength={160} defaultValue={customer?.contact} />
      </label>
    </>
  );
}

function ItemFields({ item }: { item?: Item }) {
  return (
    <>
      <label className="wide">Description
        <input name="description" required maxLength={160} defaultValue={item?.description} />
      </label>
      <label>Billing unit
        <input name="unit" required maxLength={24} placeholder="kg, litre, each" defaultValue={item?.unit} />
      </label>
      <label>HSN code
        <input name="hsn" inputMode="numeric" maxLength={8} defaultValue={item?.hsn} />
      </label>
      <label>Default rate (₹ per unit)
        <input name="rate" required inputMode="decimal" defaultValue={item && item.rate_paise / 100} />
      </label>
      <label>GST (%)
        <input name="tax" required inputMode="decimal" defaultValue={item && item.tax_bps / 100} />
      </label>
      <label className="wide">Packaging notes
        <textarea name="packaging" rows={2} maxLength={500} defaultValue={item?.packaging} />
      </label>
    </>
  );
}

function Rates({ catalogue, customer, item }: {
  catalogue: Catalogue;
  customer?: Customer;
  item?: Item;
}) {
  const [selection, select] = useState("");
  const [pending, start] = useTransition();
  const [message, report] = useState("");
  const options = customer
    ? catalogue.items.filter(row => !row.archived).map(row => ({
        id: row.id, label: `${row.description} (${row.unit})`,
      }))
    : catalogue.customers.filter(row => !row.archived).map(row => ({
        id: row.id, label: row.gstin ? `${row.name} · ${row.gstin}` : row.name,
      }));
  const selectedItem = item ?? catalogue.items.find(row => row.id === selection && !row.archived);
  const customerId = customer?.id ?? selection;
  const price = selectedItem && customerId && resolveRate(selectedItem, customerId, catalogue.rates);
  const custom = price && price.source === "Customer rate";

  function save(value: string | null) {
    if (!selectedItem || !customerId) return;
    start(async () => {
      const result = await setCustomerRate(customerId, selectedItem.id, selectedItem.unit, value);
      report("error" in result ? result.error : value === null ? "Default rate restored." : "Customer rate saved.");
    });
  }

  return (
    <section className="rates">
      <h2>Customer rates</h2>
      {options.length === 0 ? (
        <p>{customer ? "Add an inventory item to set a rate." : "Add a customer to set a rate."}</p>
      ) : (
        <form onSubmit={event => {
          event.preventDefault();
          save(String(new FormData(event.currentTarget).get("customer_rate")));
        }}>
          <fieldset disabled={pending}>
            <label className="wide">{customer ? "Item" : "Customer"}
              <select value={selection} onChange={event => {
                select(event.target.value);
                report("");
              }}>
                <option value="">Select {customer ? "an item" : "a customer"}</option>
                {options.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
              </select>
            </label>
            {selectedItem && price && (
              <>
                <div className="rate-summary wide">
                  <span>{price.source}</span>
                  <strong>{money(price.paise)} / {selectedItem.unit}</strong>
                </div>
                <label className="wide">Customer rate (₹ per {selectedItem.unit})
                  <input key={`${selection}-${price.paise}-${price.source}`} name="customer_rate" required
                    inputMode="decimal" defaultValue={custom ? price.paise / 100 : ""}
                    placeholder={String(selectedItem.rate_paise / 100)} />
                </label>
                <div className="controls wide">
                  <button type="submit">Save rate</button>
                  {custom && <button type="button" className="plain" onClick={() => save(null)}>
                    Use default ({money(selectedItem.rate_paise)})
                  </button>}
                </div>
              </>
            )}
          </fieldset>
          <div role="status">{message}</div>
        </form>
      )}
    </section>
  );
}

export function CatalogueEditor({ section, catalogue }: Props) {
  const inventory = section === "inventory";
  const noun = inventory ? "item" : "customer";
  const records = inventory ? catalogue.items : catalogue.customers;
  const [selected, select] = useState("");
  const [query, search] = useState("");
  const [archived, showArchived] = useState(false);
  const [message, report] = useState("");
  const [pending, start] = useTransition();
  const item = catalogue.items.find(row => row.id === selected);
  const customer = catalogue.customers.find(row => row.id === selected);
  const record = item ?? customer;
  const filtered = records.filter(row => {
    const terms = "name" in row ? [row.name, row.gstin, row.contact] : [row.description, row.hsn, row.unit];
    return Boolean(row.archived) === archived && terms.join(" ").toLowerCase().includes(query.trim().toLowerCase());
  });

  function choose(id: string) {
    select(id);
    report("");
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    start(async () => {
      const result = await (inventory ? saveItem : saveCustomer)(selected, data);
      if ("error" in result) return report(result.error);
      select(result.id);
      report(inventory ? "Item saved." : "Customer saved.");
    });
  }

  function toggleArchive() {
    start(async () => {
      const result = await setArchived(section, selected, !archived);
      if ("error" in result) return report(result.error);
      choose("");
      report(archived ? "Record restored." : "Record archived.");
    });
  }

  return (
    <main className="catalogue">
      <div className="heading">
        <h1>{inventory ? "Inventory" : "Customers"}</h1>
        <button disabled={pending} onClick={() => {
          showArchived(false);
          search("");
          choose("");
          document.getElementById("record-editor")?.querySelector("input")?.focus();
        }}>+ Add {noun}</button>
      </div>
      <div className="panels">
        <section className="list">
          <div className="filters">
            <input type="search" aria-label={`Search ${section}`} placeholder={inventory ? "Search description or HSN" : "Search name or GSTIN"}
              value={query} onChange={event => search(event.target.value)} />
            <label><input type="checkbox" checked={archived} disabled={pending} onChange={event => {
              showArchived(event.target.checked);
              choose("");
            }} /> Archived</label>
          </div>
          {filtered.map(row => (
            <button key={row.id} aria-pressed={selected === row.id} disabled={pending} onClick={() => choose(row.id)}>
              {"name" in row ? (
                <span><strong>{row.name}</strong><small>{row.gstin || row.contact || row.state}</small></span>
              ) : (
                <>
                  <span><strong>{row.description}</strong><small>{row.hsn && `HSN ${row.hsn}`}</small></span>
                  <span className="price">{money(row.rate_paise)} / {row.unit}</span>
                </>
              )}
            </button>
          ))}
          {!filtered.length && <p>{query ? "No matches." : `No ${archived ? "archived " : ""}${noun}s yet.`}</p>}
        </section>
        <section id="record-editor" className="editor">
          {(!archived || record) && (
            <>
              <h2>{record ? (archived ? "Archived" : "Edit") : "New"} {noun}</h2>
              <form key={selected} onSubmit={submit}>
                <fieldset disabled={pending || archived}>
                  {inventory ? <ItemFields item={item} /> : <CustomerFields customer={customer} />}
                </fieldset>
                <div className="controls">
                  {!archived && <button disabled={pending} type="submit">Save {noun}</button>}
                  {record && <button disabled={pending} type="button" className="plain" onClick={toggleArchive}>
                    {archived ? "Restore" : "Archive"} {noun}
                  </button>}
                </div>
              </form>
            </>
          )}
          <div role="status">{message}</div>
          {record && !archived && <Rates key={selected} catalogue={catalogue} customer={customer} item={item} />}
        </section>
      </div>
    </main>
  );
}
