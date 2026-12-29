-- FR-STY-001 / FR-STY-006. A prior release must precede the next start.
-- Existing overlaps stop the migration for operator review. Never alter history.
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE "BedAssignment"
  ADD CONSTRAINT "BedAssignment_release_order" CHECK (
    ("status" <> 'ACTIVE' OR "releasedAt" IS NULL) AND
    ("status" <> 'RELEASED' OR "releasedAt" IS NOT NULL) AND
    ("releasedAt" IS NULL OR "releasedAt" >= "assignedFrom"::timestamp)
  ),
  ADD CONSTRAINT "BedAssignment_bed_interval" EXCLUDE USING gist
    ("bedId" WITH =, tsrange("assignedFrom"::timestamp, "releasedAt", '[)') WITH &&)
    WHERE ("status" <> 'CANCELLED'),
  ADD CONSTRAINT "BedAssignment_stay_interval" EXCLUDE USING gist
    ("stayId" WITH =, tsrange("assignedFrom"::timestamp, "releasedAt", '[)') WITH &&)
    WHERE ("status" <> 'CANCELLED');

CREATE TABLE "Inquiry" (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "organizationId" text NOT NULL REFERENCES "Organization"(id),
  "hostelId" text NOT NULL REFERENCES "Hostel"(id),
  "roomTypeId" text REFERENCES "RoomType"(id),
  "ownerId" text REFERENCES "User"(id),
  "fullName" text NOT NULL CHECK (length(trim("fullName")) BETWEEN 2 AND 120),
  phone text NOT NULL CHECK (phone ~ '^[+][1-9][0-9]{7,14}$'),
  "expectedStart" date,
  source text NOT NULL CHECK (length(trim(source)) BETWEEN 1 AND 80),
  "consentedAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  status text NOT NULL DEFAULT 'NEW' CHECK (status IN ('NEW','CONTACTED','WAITLISTED','OFFERED','CONVERTED','DECLINED','CLOSED')),
  "residentId" text REFERENCES "Resident"(id),
  version integer NOT NULL DEFAULT 1,
  "createdAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK ((status = 'CONVERTED') = ("residentId" IS NOT NULL))
);
CREATE INDEX "Inquiry_queue" ON "Inquiry" ("hostelId", "updatedAt" DESC, id);
CREATE UNIQUE INDEX "Inquiry_open_contact" ON "Inquiry" ("hostelId", phone, lower("fullName"))
  WHERE status IN ('NEW','CONTACTED','WAITLISTED','OFFERED');

CREATE TABLE "InquiryEvent" (
  "inquiryId" uuid NOT NULL REFERENCES "Inquiry"(id),
  version integer NOT NULL,
  "requestId" uuid NOT NULL UNIQUE,
  fingerprint text NOT NULL,
  "actorId" text REFERENCES "User"(id),
  "ownerId" text REFERENCES "User"(id),
  status text NOT NULL,
  notes text NOT NULL CHECK (length(notes) <= 1000),
  "createdAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("inquiryId", version)
);
CREATE FUNCTION enforce_inquiry_transition() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'NEW' OR NEW.version <> 1 THEN RAISE EXCEPTION 'Invalid inquiry origin'; END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.version <> OLD.version + 1 OR NOT (
      (OLD.status = 'NEW' AND NEW.status IN ('NEW','CONTACTED','DECLINED','CLOSED')) OR
      (OLD.status = 'CONTACTED' AND NEW.status IN ('CONTACTED','WAITLISTED','OFFERED','DECLINED','CLOSED')) OR
      (OLD.status IN ('WAITLISTED','OFFERED') AND NEW.status IN ('WAITLISTED','OFFERED','CONVERTED','DECLINED','CLOSED'))
    ) THEN RAISE EXCEPTION 'Invalid inquiry transition'; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "Inquiry_transition" BEFORE INSERT OR UPDATE ON "Inquiry"
  FOR EACH ROW EXECUTE FUNCTION enforce_inquiry_transition();
CREATE FUNCTION protect_inquiry_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Inquiry history is append-only';
END $$;
CREATE TRIGGER "InquiryEvent_append_only" BEFORE UPDATE OR DELETE ON "InquiryEvent"
  FOR EACH ROW EXECUTE FUNCTION protect_inquiry_history();
