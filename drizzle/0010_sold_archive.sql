ALTER TABLE inventory ADD COLUMN car_changed_at TEXT;
--> statement-breakpoint
ALTER TABLE inventory ADD COLUMN archived_at TEXT;
--> statement-breakpoint
ALTER TABLE inventory ADD COLUMN photos_purged INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE TRIGGER track_vehicle_edit AFTER UPDATE OF car,booking ON inventory
WHEN NEW.archived_at IS NULL AND (NEW.car IS NOT OLD.car OR NEW.booking IS NOT OLD.booking)
BEGIN
  UPDATE inventory SET car_changed_at=CURRENT_TIMESTAMP WHERE id=NEW.id;
END;
--> statement-breakpoint
CREATE TABLE archive_runner (id INTEGER PRIMARY KEY CHECK(id=1), nonce TEXT NOT NULL, started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, last_run TEXT);
--> statement-breakpoint
CREATE INDEX archive_pending ON inventory(photos_purged,archived_at);
