CREATE TABLE store_deletions (store_id TEXT PRIMARY KEY NOT NULL, phase TEXT NOT NULL DEFAULT 'pending', lease TEXT, lease_until INTEGER);
--> statement-breakpoint
CREATE TABLE store_uploads (object_key TEXT PRIMARY KEY NOT NULL, store_id TEXT NOT NULL, started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
--> statement-breakpoint
CREATE TRIGGER guard_salespeople_insert BEFORE INSERT ON salespeople
WHEN EXISTS(SELECT 1 FROM store_deletions WHERE store_id=NEW.store_id)
BEGIN SELECT RAISE(ABORT,'STORE_DELETING'); END;
--> statement-breakpoint
CREATE TRIGGER guard_salespeople_update BEFORE UPDATE ON salespeople
WHEN EXISTS(SELECT 1 FROM store_deletions WHERE store_id=NEW.store_id)
BEGIN SELECT RAISE(ABORT,'STORE_DELETING'); END;
--> statement-breakpoint
CREATE TRIGGER guard_inventory_insert BEFORE INSERT ON inventory
WHEN EXISTS(SELECT 1 FROM store_deletions WHERE store_id=NEW.store_id)
BEGIN SELECT RAISE(ABORT,'STORE_DELETING'); END;
--> statement-breakpoint
CREATE TRIGGER guard_inventory_update BEFORE UPDATE ON inventory
WHEN EXISTS(SELECT 1 FROM store_deletions WHERE store_id=NEW.store_id)
BEGIN SELECT RAISE(ABORT,'STORE_DELETING'); END;
--> statement-breakpoint
CREATE TRIGGER guard_crm_leads_insert BEFORE INSERT ON crm_leads
WHEN EXISTS(SELECT 1 FROM store_deletions WHERE store_id=NEW.store_id)
BEGIN SELECT RAISE(ABORT,'STORE_DELETING'); END;
--> statement-breakpoint
CREATE TRIGGER guard_crm_leads_update BEFORE UPDATE ON crm_leads
WHEN EXISTS(SELECT 1 FROM store_deletions WHERE store_id=NEW.store_id)
BEGIN SELECT RAISE(ABORT,'STORE_DELETING'); END;
--> statement-breakpoint
CREATE TRIGGER guard_stock_activity_insert BEFORE INSERT ON stock_activity
WHEN EXISTS(SELECT 1 FROM store_deletions WHERE store_id=NEW.store_id)
BEGIN SELECT RAISE(ABORT,'STORE_DELETING'); END;
--> statement-breakpoint
CREATE TRIGGER guard_stock_activity_update BEFORE UPDATE ON stock_activity
WHEN EXISTS(SELECT 1 FROM store_deletions WHERE store_id=NEW.store_id)
BEGIN SELECT RAISE(ABORT,'STORE_DELETING'); END;
--> statement-breakpoint
CREATE TRIGGER guard_closed_sales_insert BEFORE INSERT ON closed_sales
WHEN EXISTS(SELECT 1 FROM store_deletions WHERE store_id=NEW.store_id)
BEGIN SELECT RAISE(ABORT,'STORE_DELETING'); END;
--> statement-breakpoint
CREATE TRIGGER guard_closed_sales_update BEFORE UPDATE ON closed_sales
WHEN EXISTS(SELECT 1 FROM store_deletions WHERE store_id=NEW.store_id)
BEGIN SELECT RAISE(ABORT,'STORE_DELETING'); END;
--> statement-breakpoint
CREATE TRIGGER guard_vehicle_history_insert BEFORE INSERT ON vehicle_history
WHEN EXISTS(SELECT 1 FROM store_deletions WHERE store_id=NEW.store_id)
BEGIN SELECT RAISE(ABORT,'STORE_DELETING'); END;
--> statement-breakpoint
CREATE TRIGGER guard_vehicle_history_update BEFORE UPDATE ON vehicle_history
WHEN EXISTS(SELECT 1 FROM store_deletions WHERE store_id=NEW.store_id)
BEGIN SELECT RAISE(ABORT,'STORE_DELETING'); END;
--> statement-breakpoint
CREATE TRIGGER guard_delivery_checks_insert BEFORE INSERT ON delivery_checks
WHEN EXISTS(SELECT 1 FROM store_deletions WHERE store_id=NEW.store_id)
BEGIN SELECT RAISE(ABORT,'STORE_DELETING'); END;
--> statement-breakpoint
CREATE TRIGGER guard_delivery_checks_update BEFORE UPDATE ON delivery_checks
WHEN EXISTS(SELECT 1 FROM store_deletions WHERE store_id=NEW.store_id)
BEGIN SELECT RAISE(ABORT,'STORE_DELETING'); END;
--> statement-breakpoint
CREATE TRIGGER guard_audit_log_insert BEFORE INSERT ON audit_log
WHEN EXISTS(SELECT 1 FROM store_deletions WHERE store_id=NEW.store_id)
BEGIN SELECT RAISE(ABORT,'STORE_DELETING'); END;
--> statement-breakpoint
CREATE TRIGGER guard_audit_log_update BEFORE UPDATE ON audit_log
WHEN EXISTS(SELECT 1 FROM store_deletions WHERE store_id=NEW.store_id)
BEGIN SELECT RAISE(ABORT,'STORE_DELETING'); END;
--> statement-breakpoint
CREATE TRIGGER guard_inventory_imports_insert BEFORE INSERT ON inventory_imports
WHEN EXISTS(SELECT 1 FROM store_deletions WHERE store_id=NEW.store_id)
BEGIN SELECT RAISE(ABORT,'STORE_DELETING'); END;
--> statement-breakpoint
CREATE TRIGGER guard_inventory_imports_update BEFORE UPDATE ON inventory_imports
WHEN EXISTS(SELECT 1 FROM store_deletions WHERE store_id=NEW.store_id)
BEGIN SELECT RAISE(ABORT,'STORE_DELETING'); END;
--> statement-breakpoint
CREATE TRIGGER guard_store_uploads_insert BEFORE INSERT ON store_uploads
WHEN EXISTS(SELECT 1 FROM store_deletions WHERE store_id=NEW.store_id)
BEGIN SELECT RAISE(ABORT,'STORE_DELETING'); END;
--> statement-breakpoint
CREATE TRIGGER guard_store_uploads_update BEFORE UPDATE ON store_uploads
WHEN EXISTS(SELECT 1 FROM store_deletions WHERE store_id=NEW.store_id)
BEGIN SELECT RAISE(ABORT,'STORE_DELETING'); END;
--> statement-breakpoint
CREATE TRIGGER guard_store_update BEFORE UPDATE OF name,disabled ON stores WHEN EXISTS(SELECT 1 FROM store_deletions WHERE store_id=OLD.id) AND (NEW.disabled<>2 OR NEW.name<>OLD.name) BEGIN SELECT RAISE(ABORT,'STORE_DELETING'); END;
--> statement-breakpoint
CREATE TRIGGER guard_store_recreate BEFORE INSERT ON stores WHEN EXISTS(SELECT 1 FROM store_deletions WHERE store_id=NEW.id) BEGIN SELECT RAISE(ABORT,'STORE_DELETING'); END;

--> statement-breakpoint
CREATE TRIGGER guard_purge_manifest BEFORE INSERT ON purge_file_manifest
WHEN NOT EXISTS(SELECT 1 FROM inventory i JOIN stores s ON s.id=i.store_id WHERE i.id=NEW.stock_id AND s.disabled=0)
BEGIN SELECT RAISE(ABORT,'STORE_DELETING'); END;
