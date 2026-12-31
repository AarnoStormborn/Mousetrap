import { database } from "../catalogue/database";
export type Row = {
  id: string;
  invoice_number: string;
  challan_number: string;
  invoice_date: string;
  customer_name: string;
  purchase_order: string;
  total_paise: number;
  items: string;
  files: string;
};

export const pageSize = 20;

export async function searchHistory(query: string, from: string, to: string, page: number) {
  const { results } = await database().prepare(`
    SELECT d.id, invoice_number, challan_number, invoice_date, customer_name, purchase_order, total_paise,
      json_extract(snapshot, '$.fields.lines') AS items,
      (SELECT json_group_object(variant, status) FROM document_files WHERE document_id=d.id) AS files
    FROM documents d
    WHERE invoice_date BETWEEN ? AND ? AND instr(lower(invoice_number || ' ' || challan_number || ' ' || search_text), ?) > 0
    ORDER BY invoice_date DESC, created_at DESC, id DESC
    LIMIT ? OFFSET ?
  `).bind(from || "0000", to || "9999-12-31", query.toLowerCase(), pageSize + 1, (page - 1) * pageSize).all<Row>();

  return results;
}
