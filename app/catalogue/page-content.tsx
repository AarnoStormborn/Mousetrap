import { connection } from "next/server";
import { Toolbar } from "../workspace";
import { readCatalogue } from "./database";
import { CatalogueEditor } from "./editor";
import type { Section } from "./model";
import "./catalogue.css";

export async function CataloguePage({ section }: { section: Section }) {
  await connection();
  const catalogue = await readCatalogue();
  return (
    <>
      <Toolbar current={section} />
      <CatalogueEditor section={section} catalogue={catalogue} />
    </>
  );
}
