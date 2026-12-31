import { hundredths, resolveRate, type Catalogue } from "../catalogue/model";

export type Draft = {
  customerId: string;
  invoiceNumber: string;
  invoiceDate: string;
  challanNumber: string;
  challanDate: string;
  purchaseOrder: string;
  orderedBy: string;
  showAmounts?: boolean;
  lines: { itemId: string; quantity: string; override: string }[];
};

export type SavedDraft = { id: string; revision: number; draft: Draft; previousRates?: string[]; issued?: import("../templates").Fields };

export function todayInIndia() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(new Date());
}

export function newDraft(date: string): Draft {
  return {
    customerId: "", invoiceNumber: "", invoiceDate: date,
    challanNumber: "", challanDate: date, purchaseOrder: "", orderedBy: "",
    lines: [{ itemId: "", quantity: "1", override: "" }],
  };
}

export function validDraft(value: unknown): value is Draft {
  if (!value || typeof value !== "object") return false;
  const draft = value as Draft;
  const text = (input: unknown, max: number) => typeof input === "string" && input.length <= max;
  const date = (input: string) => text(input, 10) && /^\d{4}-\d{2}-\d{2}$/.test(input)
    && !isNaN(Date.parse(input)) && new Date(input).toISOString().slice(0, 10) === input;
  return text(draft.customerId, 36) && text(draft.invoiceNumber, 16) && text(draft.challanNumber, 16)
    && date(draft.invoiceDate) && date(draft.challanDate)
    && text(draft.purchaseOrder, 120) && text(draft.orderedBy, 80)
    && (draft.showAmounts === undefined || typeof draft.showAmounts === "boolean")
    && Array.isArray(draft.lines) && draft.lines.length > 0 && draft.lines.length <= 50
    && draft.lines.every(line => line && text(line.itemId, 36) && text(line.quantity, 16) && text(line.override, 13));
}

function quantityUnits(value: string) {
  if (!/^\d{1,9}(?:\.\d{1,6})?$/.test(value)) return 0n;
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole + fraction.padEnd(6, "0"));
}

// All monetary calculations use integer paise, with half-up rounding per line.
function round(numerator: bigint, denominator: bigint) {
  return (numerator + denominator / 2n) / denominator;
}

export function calculate(draft: Draft, catalogue: Catalogue) {
  const customer = catalogue.customers.find(row => row.id === draft.customerId && !row.archived);
  const stateCode = customer?.state_code || customer?.gstin.slice(0, 2);
  const interstate = Boolean(stateCode && stateCode !== "27");
  let subtotal = 0n;
  let tax = 0n;
  const lines = draft.lines.map(line => {
    const item = catalogue.items.find(row => row.id === line.itemId && !row.archived);
    if (!item) return null;
    const price = resolveRate(item, draft.customerId, catalogue.rates);
    const rate = line.override === "" ? price.paise : hundredths(line.override);
    const quantity = quantityUnits(line.quantity);
    if (rate === null || !quantity) return null;
    const amount = round(quantity * BigInt(rate), 1000000n);
    const component = round(amount * BigInt(item.tax_bps), interstate ? 10000n : 20000n);
    subtotal += amount;
    tax += component;
    return {
      item, quantity: line.quantity, rate, amount: Number(amount),
      source: line.override === "" ? price.source : "Invoice rate",
    };
  });
  const total = subtotal + tax * (interstate ? 1n : 2n);
  const error = !validDraft(draft) ? "Check the dates and document details."
    : !customer ? "Select an active customer."
    : lines.some(line => !line) ? "Choose an item and enter a positive quantity and valid rate for each row."
    : total > 999999999999n ? "The total exceeds the supported amount."
    : "";
  return { customer, lines, interstate, subtotal: Number(subtotal), tax: Number(tax), total: Number(total), error };
}

export type Calculation = ReturnType<typeof calculate>;

export function documentFields(draft: Draft, calculation: Calculation) {
  const { customer, lines, interstate, tax, subtotal, total } = calculation;
  const date = (value: string) => value.split("-").reverse().join("-");
  const amount = (paise: number) => (paise / 100).toFixed(2);
  const rates = new Set(lines.map(line => line?.item.tax_bps));
  const percentage = rates.size === 1 && lines[0] ? lines[0].item.tax_bps / (interstate ? 100 : 200) : null;
  return {
    customer: customer?.name, address: customer?.address, gstin: customer?.gstin,
    state: customer?.state, stateCode: customer?.state_code || customer?.gstin.slice(0, 2),
    invoiceNumber: draft.invoiceNumber, invoiceDate: date(draft.invoiceDate),
    challanNumber: draft.challanNumber, challanDate: date(draft.challanDate),
    purchaseOrder: draft.purchaseOrder, orderedBy: draft.orderedBy, showAmounts: draft.showAmounts,
    lines: lines.flatMap(line => {
      if (!line) return [];
      const { item } = line;
      return [{
        description: [item.description, item.packaging, item.hsn && `HSN NO ${item.hsn}`].filter(Boolean).join("\n"),
        quantity: `${line.quantity} ${item.unit}`, rate: amount(line.rate), per: item.unit,
        amount: amount(line.amount),
      }];
    }),
    subtotal: amount(subtotal), total: amount(total), taxLabel: percentage === null ? "" : ` ${percentage}%`,
    ...(interstate ? { igst: amount(tax) } : { cgst: amount(tax), sgst: amount(tax) }),
  };
}
