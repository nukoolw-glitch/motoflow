CREATE TABLE delivery_checks (
 stock_id TEXT NOT NULL REFERENCES closed_sales(stock_id),
 item TEXT NOT NULL,
 owner TEXT NOT NULL,
 done INTEGER NOT NULL,
 revision INTEGER NOT NULL,
 changed_by TEXT NOT NULL,
 changed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(stock_id,item)
);
