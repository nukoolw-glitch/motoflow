CREATE TABLE closed_sales (
  stock_id TEXT PRIMARY KEY, lead_id TEXT UNIQUE NOT NULL, customer TEXT NOT NULL,
  asking REAL NOT NULL, price REAL NOT NULL, deposit REAL NOT NULL, delivery TEXT NOT NULL,
  actor TEXT NOT NULL, created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE vehicle_history (
  seq INTEGER PRIMARY KEY, stock_id TEXT NOT NULL, at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  kind TEXT NOT NULL, actor TEXT, customer TEXT
);
--> statement-breakpoint
CREATE INDEX vehicle_history_stock ON vehicle_history(stock_id,seq);
--> statement-breakpoint
ALTER TABLE inventory ADD COLUMN action_by TEXT;
--> statement-breakpoint
CREATE TRIGGER complete_vehicle_sale AFTER INSERT ON closed_sales BEGIN
  UPDATE inventory SET car=json_set(car,'$.status','sold'),revision=revision+1,action_by=NEW.actor WHERE id=NEW.stock_id;
  UPDATE crm_leads SET details=json_set(details,'$.stage','won','$.car',NEW.stock_id,'$.followup',''),revision=revision+1 WHERE id=NEW.lead_id;
END;
--> statement-breakpoint
CREATE TRIGGER vehicle_status_history AFTER UPDATE OF car ON inventory
WHEN json_extract(NEW.car,'$.status') IS NOT json_extract(OLD.car,'$.status')
BEGIN
  INSERT INTO vehicle_history(stock_id,kind,actor,customer)
  VALUES(NEW.id,json_extract(NEW.car,'$.status'),NEW.action_by,
    CASE WHEN json_extract(NEW.car,'$.status')='sold' THEN (SELECT customer FROM closed_sales WHERE stock_id=NEW.id)
    ELSE coalesce(json_extract(NEW.booking,'$.customer'),json_extract(OLD.booking,'$.customer')) END);
END;
