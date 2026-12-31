export type Customer = {
  id: string;
  name: string;
  address: string;
  gstin: string;
  state: string;
  state_code: string;
  contact: string;
  archived: number;
};

export type Item = {
  id: string;
  description: string;
  hsn: string;
  unit: string;
  packaging: string;
  tax_bps: number;
  rate_paise: number;
  archived: number;
};

export type CustomerRate = {
  customer_id: string;
  item_id: string;
  rate_paise: number;
};

export type Catalogue = {
  customers: Customer[];
  items: Item[];
  rates: CustomerRate[];
};

export type Section = "customers" | "inventory";

export function hundredths(value: string) {
  if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

export function resolveRate(item: Item, customerId: string, rates: CustomerRate[]) {
  const custom = rates.find(rate => rate.customer_id === customerId && rate.item_id === item.id);
  return {
    paise: custom?.rate_paise ?? item.rate_paise,
    source: custom ? "Customer rate" : "Default rate",
  };
}

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function money(paise: number) {
  return inr.format(paise / 100);
}
