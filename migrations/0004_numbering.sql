CREATE TABLE number_series (
  year INTEGER NOT NULL CHECK (year BETWEEN 2000 AND 9998),
  series TEXT NOT NULL CHECK (series IN ('invoice', 'challan')),
  starting_serial INTEGER NOT NULL CHECK (starting_serial BETWEEN 1 AND CASE series WHEN 'challan' THEN 99999 ELSE 99999999 END),
  next_serial INTEGER NOT NULL CHECK (next_serial BETWEEN starting_serial AND CASE series WHEN 'challan' THEN 100000 ELSE 100000000 END),
  PRIMARY KEY (year, series)
);

ALTER TABLE documents ADD COLUMN draft_id TEXT REFERENCES drafts(id);
ALTER TABLE documents ADD COLUMN challan_number TEXT NOT NULL DEFAULT '';
UPDATE documents SET challan_number = coalesce(json_extract(snapshot, '$.draft.challanNumber'), '');

CREATE UNIQUE INDEX document_draft ON documents(draft_id);
CREATE UNIQUE INDEX invoice_serial ON documents(invoice_number) WHERE invoice_number <> '' AND draft_id IS NOT NULL;
CREATE UNIQUE INDEX challan_serial ON documents(challan_number) WHERE challan_number <> '' AND draft_id IS NOT NULL;
