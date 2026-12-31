CREATE TABLE documents (
  id TEXT PRIMARY KEY NOT NULL,
  invoice_number TEXT NOT NULL,
  invoice_date TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  purchase_order TEXT NOT NULL,
  total_paise INTEGER NOT NULL CHECK (total_paise >= 0),
  search_text TEXT NOT NULL,
  snapshot TEXT NOT NULL CHECK (json_valid(snapshot)),
  created_at INTEGER NOT NULL
);

CREATE INDEX documents_date ON documents(invoice_date DESC, created_at DESC);
CREATE INDEX documents_created ON documents(created_at DESC, id);

CREATE TABLE document_files (
  document_id TEXT NOT NULL REFERENCES documents(id),
  variant TEXT NOT NULL CHECK (variant IN ('invoice', 'challan', 'priced-challan')),
  status TEXT NOT NULL CHECK (status IN ('pending', 'ready', 'failed')),
  PRIMARY KEY (document_id, variant)
);

ALTER TABLE drafts ADD COLUMN source_id TEXT REFERENCES documents(id);
