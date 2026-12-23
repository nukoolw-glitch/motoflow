ALTER TABLE stores ADD COLUMN mobile_phone TEXT;
--> statement-breakpoint
CREATE TABLE push_subscriptions (id TEXT PRIMARY KEY NOT NULL, store_id TEXT NOT NULL, user_id TEXT NOT NULL, endpoint TEXT NOT NULL UNIQUE, last_test INTEGER NOT NULL DEFAULT 0);
--> statement-breakpoint
CREATE TABLE push_outbox (id INTEGER PRIMARY KEY AUTOINCREMENT, store_id TEXT NOT NULL, subscription_id TEXT NOT NULL, lead_id TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, lease_until INTEGER NOT NULL DEFAULT 0, last_status TEXT, UNIQUE(subscription_id,lead_id));
--> statement-breakpoint
CREATE INDEX push_pending ON push_outbox(store_id,lease_until);
--> statement-breakpoint
CREATE TRIGGER remove_push_jobs AFTER DELETE ON push_subscriptions BEGIN DELETE FROM push_outbox WHERE subscription_id=OLD.id; END;
--> statement-breakpoint
CREATE TRIGGER remove_user_push AFTER DELETE ON salespeople BEGIN DELETE FROM push_subscriptions WHERE user_id=OLD.id; END;
--> statement-breakpoint
CREATE TRIGGER disable_user_push AFTER UPDATE OF disabled,role ON salespeople WHEN NEW.disabled<>0 OR NEW.role<>'store_admin' BEGIN DELETE FROM push_subscriptions WHERE user_id=NEW.id; END;
--> statement-breakpoint
CREATE TRIGGER guard_push_subscriptions_insert BEFORE INSERT ON push_subscriptions WHEN EXISTS(SELECT 1 FROM store_deletions WHERE store_id=NEW.store_id) BEGIN SELECT RAISE(ABORT,'STORE_DELETING'); END;
--> statement-breakpoint
CREATE TRIGGER guard_push_subscriptions_update BEFORE UPDATE ON push_subscriptions WHEN EXISTS(SELECT 1 FROM store_deletions WHERE store_id=NEW.store_id) BEGIN SELECT RAISE(ABORT,'STORE_DELETING'); END;
--> statement-breakpoint
CREATE TRIGGER guard_push_outbox_insert BEFORE INSERT ON push_outbox WHEN EXISTS(SELECT 1 FROM store_deletions WHERE store_id=NEW.store_id) BEGIN SELECT RAISE(ABORT,'STORE_DELETING'); END;
--> statement-breakpoint
CREATE TRIGGER guard_push_outbox_update BEFORE UPDATE ON push_outbox WHEN EXISTS(SELECT 1 FROM store_deletions WHERE store_id=NEW.store_id) BEGIN SELECT RAISE(ABORT,'STORE_DELETING'); END;
