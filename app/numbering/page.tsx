import { connection } from "next/server";
import { database } from "../catalogue/database";
import { todayInIndia } from "../invoice/model";
import { Toolbar } from "../workspace";
import { financialYear, maxSerial, serialLabel, yearLabel } from "./model";
import { Setup } from "./setup";
import "./numbering.css";

export default async function Numbering() {
  await connection();
  const year = financialYear(todayInIndia());
  const { results } = await database().prepare("SELECT * FROM number_series ORDER BY year DESC, series DESC")
    .all<{ year: number; series: string; next_serial: number; starting_serial: number }>();
  const years = [...new Set([year, year + 1, ...results.map(row => row.year)])];
  return (
    <>
      <Toolbar current="numbering" />
      <main className="numbering">
        <h1>Document numbering</h1>
        <p>Enter the next unused serial from each register. You can set the starting numbers once per financial year.</p>
        {years.map(value => {
          const rows = results.filter(row => row.year === value);
          return (
            <section key={value}>
              <h2>FY {yearLabel(value)}</h2>
              {rows.length ? rows.map(row => (
                <div className="series-row" key={row.series}>
                  <strong>{row.series === "invoice" ? "Invoice" : "Delivery challan"}</strong>
                  <span>Started at {serialLabel(row.series, row.starting_serial, value)}</span>
                  <span>Next {row.next_serial > maxSerial(row.series) ? "— series exhausted" : serialLabel(row.series, row.next_serial, value)}</span>
                </div>
              )) : <Setup year={value} />}
            </section>
          );
        })}
      </main>
    </>
  );
}
