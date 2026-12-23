CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  actor_id TEXT,
  actor_name TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  summary TEXT NOT NULL,
  before_json TEXT,
  after_json TEXT
);
--> statement-breakpoint
CREATE INDEX audit_log_at_idx ON audit_log(at DESC, id DESC);
--> statement-breakpoint
CREATE INDEX audit_log_entity_idx ON audit_log(entity_type, entity_id, id DESC);
