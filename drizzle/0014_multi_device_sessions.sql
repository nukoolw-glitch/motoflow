CREATE TABLE login_sessions (token TEXT PRIMARY KEY NOT NULL, user_id TEXT NOT NULL, store_id TEXT NOT NULL, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX login_sessions_user ON login_sessions(user_id);
--> statement-breakpoint
CREATE INDEX login_sessions_expiry ON login_sessions(expires);
--> statement-breakpoint
CREATE VIEW active_login_sessions AS SELECT a.token,a.user_id,a.store_id,a.expires FROM login_sessions a JOIN salespeople p ON p.id=a.user_id AND p.store_id=a.store_id JOIN stores s ON s.id=p.store_id WHERE p.disabled=0 AND s.disabled=0 UNION ALL SELECT p.session,p.id,p.store_id,p.expires FROM salespeople p JOIN stores s ON s.id=p.store_id WHERE p.session IS NOT NULL AND p.disabled=0 AND s.disabled=0;
--> statement-breakpoint
CREATE TRIGGER revoke_deleted_user_sessions AFTER DELETE ON salespeople BEGIN DELETE FROM login_sessions WHERE user_id=OLD.id; END;
--> statement-breakpoint
CREATE TRIGGER revoke_changed_user_sessions AFTER UPDATE OF verifier,disabled,store_id ON salespeople WHEN NEW.verifier IS NOT OLD.verifier OR NEW.disabled<>0 OR NEW.store_id<>OLD.store_id BEGIN DELETE FROM login_sessions WHERE user_id=OLD.id; UPDATE salespeople SET session=NULL,expires=NULL WHERE id=NEW.id; END;
--> statement-breakpoint
CREATE TRIGGER revoke_disabled_store_sessions AFTER UPDATE OF disabled ON stores WHEN NEW.disabled<>0 BEGIN DELETE FROM login_sessions WHERE store_id=OLD.id; END;
--> statement-breakpoint
CREATE TRIGGER guard_login_sessions_insert BEFORE INSERT ON login_sessions WHEN EXISTS(SELECT 1 FROM store_deletions WHERE store_id=NEW.store_id) OR NOT EXISTS(SELECT 1 FROM salespeople p JOIN stores s ON s.id=p.store_id WHERE p.id=NEW.user_id AND p.store_id=NEW.store_id AND p.disabled=0 AND s.disabled=0) BEGIN SELECT RAISE(ABORT,'ACCOUNT_UNAVAILABLE'); END;
