import Link from "next/link";
import { PrintButton, SignOut } from "./print-button";
import { DocumentTemplate, type DocumentKind } from "./templates";
import type { Section } from "./catalogue/model";

export function Toolbar({ current }: { current: DocumentKind | Section | "history" | "numbering" }) {
  const template = current === "challan";
  return (
    <header className="toolbar">
      <div className="brand">
        <img src="/kirti.jpg" alt="" width="40" height="32" />
        Kirti Chemicals
      </div>
      <nav aria-label="Main">
        <Link href="/" aria-current={current === "invoice" ? "page" : undefined}>
          New invoice
        </Link>
        <Link href="/history" aria-current={current === "history" ? "page" : undefined}>
          History
        </Link>
        <Link href="/numbering" aria-current={current === "numbering" ? "page" : undefined}>
          Numbering
        </Link>
        <Link href="/challan" aria-current={current === "challan" ? "page" : undefined}>
          Blank challan
        </Link>
        <Link href="/inventory" aria-current={current === "inventory" ? "page" : undefined}>
          Inventory
        </Link>
        <Link href="/customers" aria-current={current === "customers" ? "page" : undefined}>
          Customers
        </Link>
      </nav>
      <div className="account">
        {template && <PrintButton />}
        <SignOut />
      </div>
    </header>
  );
}

export function Workspace({ kind }: { kind: DocumentKind }) {
  return (
    <>
      <Toolbar current={kind} />
      <main className="preview">
        <DocumentTemplate kind={kind} />
      </main>
    </>
  );
}
