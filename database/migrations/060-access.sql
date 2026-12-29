-- Retire the bookkeeping table left by the former ORM. It holds only the names
-- of the two migrations already captured in schema.sql. No business data.
-- Refuse to continue if that history shows an unfinished or unknown migration.
DO $$
BEGIN
  IF to_regclass('public._prisma_migrations') IS NOT NULL THEN
    IF EXISTS (
      SELECT FROM public._prisma_migrations
      WHERE rolled_back_at IS NULL AND (
        finished_at IS NULL OR
        migration_name NOT IN ('20260825085440_init_hms', '20260826041418_audit_ip_index'))
    ) THEN
      RAISE EXCEPTION 'Unrecognised or unfinished legacy migration history; review before upgrading';
    END IF;
    DROP TABLE public._prisma_migrations;
  END IF;
END $$;

-- FR-IAM-008. Optional access window [accessStartsAt, accessEndsAt).
-- NULL on either side leaves that side open, so existing accounts are unchanged.
ALTER TABLE "User"
  ADD COLUMN "accessStartsAt" timestamptz,
  ADD COLUMN "accessEndsAt" timestamptz,
  ADD CONSTRAINT "User_access_window" CHECK (
    "accessStartsAt" IS NULL OR "accessEndsAt" IS NULL OR "accessEndsAt" > "accessStartsAt");

-- FR-ORG-009 / FR-CFG-001. Record the value in force when tracking begins.
-- This is an observation at migration time, not invented earlier history.
ALTER TABLE hms_setting_version ADD COLUMN approval_reference text
  CHECK (approval_reference IS NULL OR length(btrim(approval_reference)) BETWEEN 1 AND 120);
CREATE INDEX hms_setting_version_lookup ON hms_setting_version (setting_id, effective_at DESC, version DESC);

INSERT INTO hms_setting_version (setting_id, effective_at, actor_id, old_value, new_value)
SELECT s.id, date_trunc('milliseconds', clock_timestamp()), NULL, NULL, s.value FROM "Setting" s
WHERE NOT s."isSecret" AND NOT EXISTS (SELECT FROM hms_setting_version v WHERE v.setting_id = s.id)
ORDER BY s.key;

CREATE OR REPLACE FUNCTION hms_capture_setting() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."isSecret" THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND (OLD."isSecret" OR OLD.value = NEW.value) THEN RETURN NEW; END IF;
  -- Millisecond precision matches the application clock used for as-of lookups.
  INSERT INTO hms_setting_version(setting_id, effective_at, actor_id, old_value, new_value, approval_reference)
  VALUES (NEW.id, date_trunc('milliseconds', clock_timestamp()), NEW."updatedById",
    CASE WHEN TG_OP = 'UPDATE' THEN OLD.value END, NEW.value,
    NULLIF(current_setting('hms.approval_reference', true), ''));
  RETURN NEW;
END;
$$;
