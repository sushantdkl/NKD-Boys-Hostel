-- This release supports isolated installations only. Existing multi-property
-- databases must be assessed separately before running this migration.
CREATE UNIQUE INDEX hms_one_organization ON "Organization" ((true));
CREATE UNIQUE INDEX hms_one_hostel ON "Hostel" ((true));

CREATE TABLE hms_rate_limit (
  bucket text PRIMARY KEY,
  started_at timestamptz NOT NULL DEFAULT now(),
  attempts integer NOT NULL CHECK (attempts > 0)
);
CREATE INDEX hms_limit_expiry ON hms_rate_limit (started_at);
CREATE INDEX hms_active_reset ON "PasswordResetToken" ("userId", "expiresAt") WHERE "usedAt" IS NULL;

ALTER TABLE "Visitor" ADD COLUMN "verifiedAt" timestamptz,
 ADD COLUMN "checkedOutBy" text REFERENCES "User" (id),
 ADD CONSTRAINT visitor_time_order CHECK ("checkOutAt" IS NULL OR "checkOutAt" >= "checkInAt");
CREATE UNIQUE INDEX visitor_open_contact ON "Visitor" ("hostelId", phone)
 WHERE "checkOutAt" IS NULL AND phone IS NOT NULL;

CREATE FUNCTION hms_protect_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Historical records are immutable' USING ERRCODE = '23514';
END;
$$;
CREATE TRIGGER preserve_stock_movements BEFORE DELETE OR UPDATE ON "StockMovement"
 FOR EACH ROW EXECUTE FUNCTION hms_protect_history();

CREATE TABLE hms_setting_version (
  version bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  setting_id text NOT NULL REFERENCES "Setting"(id),
  effective_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  actor_id text REFERENCES "User"(id),
  old_value text,
  new_value text NOT NULL
);
CREATE FUNCTION hms_capture_setting() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."isSecret" OR OLD."isSecret" THEN RETURN NEW; END IF;
  INSERT INTO hms_setting_version(setting_id, actor_id, old_value, new_value)
  VALUES (NEW.id, NEW."updatedById", OLD.value, NEW.value);
  RETURN NEW;
END;
$$;
CREATE TRIGGER version_setting AFTER INSERT OR UPDATE OF value ON "Setting"
 FOR EACH ROW EXECUTE FUNCTION hms_capture_setting();
CREATE TRIGGER preserve_setting_history BEFORE DELETE OR UPDATE ON hms_setting_version
 FOR EACH ROW EXECUTE FUNCTION hms_protect_history();
