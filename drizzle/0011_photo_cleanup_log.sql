ALTER TABLE inventory ADD COLUMN purge_finished_at TEXT;
--> statement-breakpoint
ALTER TABLE inventory ADD COLUMN purge_file_count INTEGER;
--> statement-breakpoint
ALTER TABLE inventory ADD COLUMN purge_failed_at TEXT;
--> statement-breakpoint
CREATE TABLE purge_file_manifest (stock_id TEXT NOT NULL,object_key TEXT NOT NULL,PRIMARY KEY(stock_id,object_key));
--> statement-breakpoint
CREATE TRIGGER forget_completed_manifest AFTER UPDATE OF photos_purged ON inventory
WHEN NEW.photos_purged=1 AND OLD.photos_purged=0 BEGIN
  DELETE FROM purge_file_manifest WHERE stock_id=NEW.id;
END;
