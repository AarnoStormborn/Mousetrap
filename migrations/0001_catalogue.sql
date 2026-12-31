CREATE TABLE customers (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  address TEXT NOT NULL DEFAULT '',
  gstin TEXT NOT NULL DEFAULT '',
  state TEXT NOT NULL DEFAULT '',
  state_code TEXT NOT NULL DEFAULT '',
  contact TEXT NOT NULL DEFAULT '',
  archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1))
);

CREATE UNIQUE INDEX customer_gstin ON customers(gstin) WHERE gstin <> '';
CREATE INDEX customer_name ON customers(name COLLATE NOCASE);

CREATE TABLE items (
  id TEXT PRIMARY KEY NOT NULL,
  description TEXT NOT NULL CHECK (length(trim(description)) > 0),
  hsn TEXT NOT NULL DEFAULT '',
  unit TEXT NOT NULL CHECK (length(trim(unit)) > 0),
  packaging TEXT NOT NULL DEFAULT '',
  tax_bps INTEGER NOT NULL CHECK (tax_bps BETWEEN 0 AND 10000),
  rate_paise INTEGER NOT NULL CHECK (rate_paise >= 0),
  archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1))
);

CREATE INDEX item_description ON items(description COLLATE NOCASE);

CREATE TABLE customer_rates (
  customer_id TEXT NOT NULL REFERENCES customers(id),
  item_id TEXT NOT NULL REFERENCES items(id),
  rate_paise INTEGER NOT NULL CHECK (rate_paise >= 0),
  PRIMARY KEY (customer_id, item_id)
);

CREATE INDEX rates_by_item ON customer_rates(item_id);
