CREATE TABLE stores (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  logo_url TEXT,
  header_text TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  disabled INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
ALTER TABLE salespeople ADD COLUMN store_id TEXT NOT NULL DEFAULT 'legacy';
--> statement-breakpoint
ALTER TABLE salespeople ADD COLUMN role TEXT NOT NULL DEFAULT 'sales';
--> statement-breakpoint
ALTER TABLE inventory ADD COLUMN store_id TEXT NOT NULL DEFAULT 'legacy';
--> statement-breakpoint
ALTER TABLE crm_leads ADD COLUMN store_id TEXT NOT NULL DEFAULT 'legacy';
--> statement-breakpoint
ALTER TABLE stock_activity ADD COLUMN store_id TEXT NOT NULL DEFAULT 'legacy';
--> statement-breakpoint
ALTER TABLE closed_sales ADD COLUMN store_id TEXT NOT NULL DEFAULT 'legacy';
--> statement-breakpoint
ALTER TABLE vehicle_history ADD COLUMN store_id TEXT NOT NULL DEFAULT 'legacy';
--> statement-breakpoint
ALTER TABLE delivery_checks ADD COLUMN store_id TEXT NOT NULL DEFAULT 'legacy';
--> statement-breakpoint
ALTER TABLE audit_log ADD COLUMN store_id TEXT NOT NULL DEFAULT 'legacy';
--> statement-breakpoint
CREATE TABLE inventory_imports (store_id TEXT PRIMARY KEY NOT NULL, imported_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
--> statement-breakpoint
CREATE INDEX inventory_store_idx ON inventory(store_id);
--> statement-breakpoint
CREATE INDEX leads_store_idx ON crm_leads(store_id);
--> statement-breakpoint
CREATE INDEX sellers_store_idx ON salespeople(store_id, disabled, role);
--> statement-breakpoint
CREATE INDEX sales_store_idx ON closed_sales(store_id, created);
--> statement-breakpoint
CREATE INDEX audit_store_idx ON audit_log(store_id, id DESC);
--> statement-breakpoint
DROP TRIGGER stock_status_changed;
--> statement-breakpoint
CREATE TRIGGER stock_status_changed AFTER UPDATE OF car ON inventory
WHEN json_extract(NEW.car,'$.status') IN ('reserved','sold')
 AND json_extract(OLD.car,'$.status') IS NOT json_extract(NEW.car,'$.status')
BEGIN
  INSERT INTO stock_activity(kind,stock_id,store_id) VALUES(json_extract(NEW.car,'$.status'),NEW.id,NEW.store_id);
END;
--> statement-breakpoint
DROP TRIGGER vehicle_status_history;
--> statement-breakpoint
CREATE TRIGGER vehicle_status_history AFTER UPDATE OF car ON inventory
WHEN json_extract(NEW.car,'$.status') IS NOT json_extract(OLD.car,'$.status')
BEGIN
  INSERT INTO vehicle_history(stock_id,store_id,kind,actor,customer)
  VALUES(NEW.id,NEW.store_id,json_extract(NEW.car,'$.status'),NEW.action_by,
    CASE WHEN json_extract(NEW.car,'$.status')='sold' THEN (SELECT customer FROM closed_sales WHERE stock_id=NEW.id AND store_id=NEW.store_id)
    ELSE coalesce(json_extract(NEW.booking,'$.customer'),json_extract(OLD.booking,'$.customer')) END);
END;
--> statement-breakpoint
DROP TRIGGER complete_vehicle_sale;
--> statement-breakpoint
CREATE TRIGGER complete_vehicle_sale AFTER INSERT ON closed_sales BEGIN
  UPDATE inventory SET car=json_set(car,'$.status','sold'),revision=revision+1,action_by=NEW.actor WHERE id=NEW.stock_id AND store_id=NEW.store_id;
  UPDATE crm_leads SET details=json_set(details,'$.stage','won','$.car',(SELECT json_extract(car,'$.stock_id') FROM inventory WHERE id=NEW.stock_id AND store_id=NEW.store_id),'$.followup',''),revision=revision+1 WHERE id=NEW.lead_id AND store_id=NEW.store_id;
END;
--> statement-breakpoint
DROP TRIGGER transfer_sales_work;
--> statement-breakpoint
CREATE TRIGGER transfer_sales_work AFTER UPDATE OF disabled ON salespeople
WHEN NEW.disabled=1 AND OLD.disabled=0 AND NEW.successor IS NOT NULL
BEGIN
  UPDATE crm_leads SET details=json_set(details,'$.assignee',NEW.successor), revision=revision+1 WHERE store_id=NEW.store_id AND json_extract(details,'$.assignee')=NEW.id AND json_extract(details,'$.stage') NOT IN ('won','lost');
  UPDATE inventory SET booked_by=NEW.successor,revision=revision+1 WHERE store_id=NEW.store_id AND booked_by=NEW.id AND json_extract(car,'$.status')='reserved';
END;
