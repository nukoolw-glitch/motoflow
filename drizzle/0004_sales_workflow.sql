ALTER TABLE salespeople ADD COLUMN disabled INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE salespeople ADD COLUMN successor TEXT;
--> statement-breakpoint
ALTER TABLE inventory ADD COLUMN booking TEXT;
--> statement-breakpoint
CREATE TRIGGER clear_booking AFTER UPDATE OF car ON inventory
WHEN json_extract(NEW.car,'$.status')='available' AND NEW.booking IS NOT NULL
BEGIN
  UPDATE inventory SET booking=NULL WHERE id=NEW.id;
END;
--> statement-breakpoint
CREATE TRIGGER transfer_sales_work AFTER UPDATE OF disabled ON salespeople
WHEN NEW.disabled=1 AND OLD.disabled=0 AND NEW.successor IS NOT NULL
BEGIN
  UPDATE crm_leads SET details=json_set(details,'$.assignee',NEW.successor), revision=revision+1 WHERE json_extract(details,'$.assignee')=NEW.id AND json_extract(details,'$.stage') NOT IN ('won','lost');
  UPDATE inventory SET booked_by=NEW.successor,revision=revision+1 WHERE booked_by=NEW.id AND json_extract(car,'$.status')='reserved';
END;
