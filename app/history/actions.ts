"use server";

import { redirect } from "next/navigation";
import { copyToDraft } from "./copy";

export async function duplicate(form: FormData) {
  const id = form.get("id");
  if (typeof id !== "string") return;
  const copy = await copyToDraft(id);
  if (copy) redirect(`/?draft=${copy.id}`);
}
