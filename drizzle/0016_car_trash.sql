ALTER TABLE stores ADD COLUMN retention_days INTEGER NOT NULL DEFAULT 30;
--> statement-breakpoint
ALTER TABLE inventory ADD COLUMN trash_until TEXT;
