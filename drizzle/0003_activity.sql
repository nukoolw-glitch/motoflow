CREATE TABLE stock_activity (at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, kind TEXT NOT NULL, stock_id TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX stock_activity_at ON stock_activity(at);
--> statement-breakpoint
CREATE TRIGGER stock_status_changed AFTER UPDATE OF car ON inventory
WHEN json_extract(NEW.car,'$.status') IN ('reserved','sold')
 AND json_extract(OLD.car,'$.status') IS NOT json_extract(NEW.car,'$.status')
BEGIN
  INSERT INTO stock_activity(kind,stock_id) VALUES(json_extract(NEW.car,'$.status'),NEW.id);
END;
