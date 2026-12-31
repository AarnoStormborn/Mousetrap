"use server";

import { refresh } from "next/cache";
import * as service from "./service";

async function changed(result: Promise<{ id: string } | { error: string }>) {
  const value = await result;
  if ("id" in value) refresh();
  return value;
}

export async function saveCustomer(id: string, data: FormData) {
  return changed(service.saveCustomer(id, data));
}

export async function saveItem(id: string, data: FormData) {
  return changed(service.saveItem(id, data));
}

export async function setArchived(section: string, id: string, archived: boolean) {
  return changed(service.setArchived(section, id, archived));
}

export async function setCustomerRate(customer: string, item: string, unit: string, value: string | null) {
  return changed(service.setCustomerRate(customer, item, unit, value));
}
