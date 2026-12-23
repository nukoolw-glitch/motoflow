ALTER TABLE salespeople ADD COLUMN username TEXT;
--> statement-breakpoint
CREATE UNIQUE INDEX sales_username ON salespeople(username);
--> statement-breakpoint
ALTER TABLE salespeople ADD COLUMN verifier TEXT;
--> statement-breakpoint
ALTER TABLE salespeople ADD COLUMN temporary INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE salespeople ADD COLUMN session TEXT;
--> statement-breakpoint
ALTER TABLE salespeople ADD COLUMN expires INTEGER;
--> statement-breakpoint
CREATE TABLE inventory (id TEXT PRIMARY KEY NOT NULL, car TEXT NOT NULL, booked_by TEXT, revision INTEGER NOT NULL DEFAULT 1);
--> statement-breakpoint
CREATE TABLE login_limits (id TEXT PRIMARY KEY NOT NULL, attempts INTEGER NOT NULL, until INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE inventory_import (id INTEGER PRIMARY KEY NOT NULL);
