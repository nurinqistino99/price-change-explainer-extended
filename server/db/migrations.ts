// Database migrations, applied in order at start. Never edit a released migration:
// add a new one with the next version number.
export const MIGRATIONS: { version: number, name: string, sql: string }[] = [
  {
    version: 1,
    name: 'init',
    sql: `
-- Schema version 1. Money is stored as TEXT decimals (never REAL). Dates are 'YYYY-MM-DD'
-- calendar dates in Malaysia time (Asia/Kuala_Lumpur); timestamps are UTC ISO-8601.

CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('supplier', 'item_manager', 'procurement', 'admin')),
  supplier_code TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  failed_logins INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- Read-only copies of the legacy export files (replaced by each import run)
CREATE TABLE suppliers (code TEXT PRIMARY KEY, name TEXT NOT NULL, country TEXT, currency TEXT);
CREATE TABLE items (code TEXT PRIMARY KEY, description TEXT NOT NULL, uom TEXT);
CREATE TABLE sap_prices (
  supplier_code TEXT NOT NULL, item_code TEXT NOT NULL, net_price TEXT NOT NULL,
  currency TEXT NOT NULL, per TEXT NOT NULL, valid_from TEXT NOT NULL, valid_to TEXT NOT NULL
);
CREATE TABLE fx_rates (currency TEXT NOT NULL, valid_from TEXT NOT NULL, rate TEXT NOT NULL);
CREATE TABLE bom (
  product TEXT NOT NULL, product_desc TEXT NOT NULL, item_no TEXT NOT NULL, item_code TEXT NOT NULL,
  qty TEXT NOT NULL, unit_cost TEXT NOT NULL, value TEXT NOT NULL
);
CREATE TABLE old_bom (
  product TEXT NOT NULL, item_code TEXT NOT NULL, description TEXT, qty TEXT, unit_cost TEXT,
  ext_cost TEXT, source_file TEXT NOT NULL, source_row INTEGER NOT NULL
);
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE import_runs (
  id INTEGER PRIMARY KEY, at TEXT NOT NULL, by_user TEXT, summary TEXT NOT NULL, flags TEXT NOT NULL
);

-- The system's own data
CREATE TABLE submissions (
  id INTEGER PRIMARY KEY,
  supplier_code TEXT NOT NULL,
  item_code TEXT NOT NULL,
  price TEXT NOT NULL,
  currency TEXT NOT NULL,
  per INTEGER NOT NULL CHECK (per IN (1, 100, 1000)),
  effective_date TEXT NOT NULL,
  reason TEXT NOT NULL,
  previous_price TEXT,
  change_pct TEXT,
  flagged INTEGER NOT NULL DEFAULT 0,
  flag_note TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  decision_reason TEXT,
  decided_by TEXT,
  decided_at TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_sub_supplier ON submissions(supplier_code);
CREATE INDEX idx_sub_status ON submissions(status);

-- Audit trail (PR-4): the application can only add rows; triggers refuse changes and deletes.
CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY,
  at TEXT NOT NULL,
  user_id INTEGER,
  username TEXT,
  action TEXT NOT NULL,
  entity TEXT,
  entity_id TEXT,
  old_value TEXT,
  new_value TEXT,
  reason TEXT,
  request_id TEXT
);
CREATE TRIGGER audit_no_update BEFORE UPDATE ON audit_log
BEGIN SELECT RAISE(ABORT, 'audit records cannot be changed'); END;
CREATE TRIGGER audit_no_delete BEFORE DELETE ON audit_log
BEGIN SELECT RAISE(ABORT, 'audit records cannot be deleted'); END;

CREATE TABLE ai_calls (
  id INTEGER PRIMARY KEY, at TEXT NOT NULL, day TEXT NOT NULL, user_id INTEGER, product TEXT,
  model TEXT, prompt_version TEXT, status TEXT NOT NULL, tokens_in INTEGER, tokens_out INTEGER,
  cost_usd TEXT, seconds TEXT
);
`,
  },
]
