import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./workspace.css";

export const metadata: Metadata = {
  title: "Invoices | Kirti Chemicals",
  icons: { icon: "/kirti.jpg" },
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-IN">
      <head><link rel="stylesheet" href="/templates.css" /></head>
      <body>{children}</body>
    </html>
  );
}
