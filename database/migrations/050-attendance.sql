-- Legacy leave dates are both inclusive. A request that straddles the final
-- day of another open leave conflicts, even under simultaneous submissions.
ALTER TABLE "LeaveRequest"
  ADD CONSTRAINT "LeaveRequest_open_dates" EXCLUDE USING gist
  ("residentId" WITH =, daterange("fromDate", "toDate", '[]') WITH &&)
  WHERE (status IN ('REQUESTED', 'APPROVED', 'IN_PROGRESS', 'OVERDUE'));
CREATE UNIQUE INDEX "AttendanceEvent_correction_once" ON "AttendanceEvent" ("correctsId")
  WHERE "correctsId" IS NOT NULL;

CREATE TABLE "AttendanceBatch" (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "organizationId" text NOT NULL REFERENCES "Organization"(id),
  "actorId" text NOT NULL REFERENCES "User"(id),
  "occurredAt" timestamp(3) NOT NULL,
  fingerprint text NOT NULL,
  count integer NOT NULL CHECK (count BETWEEN 1 AND 200),
  "createdAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("organizationId", "actorId", "occurredAt")
);
CREATE TABLE "AttendanceBatchMark" (
  "batchId" uuid NOT NULL REFERENCES "AttendanceBatch"(id),
  "stayId" text NOT NULL REFERENCES "Stay"(id),
  "occurredAt" timestamp(3) NOT NULL,
  "eventId" text NOT NULL UNIQUE REFERENCES "AttendanceEvent"(id),
  PRIMARY KEY ("stayId", "occurredAt"),
  UNIQUE ("batchId", "stayId")
);
CREATE TRIGGER preserve_attendance_batch BEFORE DELETE OR UPDATE ON "AttendanceBatch"
  FOR EACH ROW EXECUTE FUNCTION hms_protect_history();
CREATE TRIGGER preserve_attendance_mark BEFORE DELETE OR UPDATE ON "AttendanceBatchMark"
  FOR EACH ROW EXECUTE FUNCTION hms_protect_history();
