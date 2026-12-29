-- FR-RES-007. Compare identity references without spacing, punctuation, case
-- or Devanagari digit differences. The entered value is kept as written.
CREATE FUNCTION hms_identity_key(value text) RETURNS text LANGUAGE sql IMMUTABLE STRICT AS $$
  SELECT upper(regexp_replace(translate(value, '०१२३४५६७८९', '0123456789'), '[[:space:][:punct:]]', '', 'g'))
$$;

-- Separate from "Resident" so ordinary profile reads never carry an ID number.
CREATE TABLE hms_resident_identity (
  resident_id text NOT NULL REFERENCES "Resident"(id),
  id_type "IdentificationType" NOT NULL,
  reference text NOT NULL CHECK (length(btrim(reference)) BETWEEN 1 AND 60),
  reference_key text NOT NULL GENERATED ALWAYS AS (hms_identity_key(reference)) STORED CHECK (reference_key <> ''),
  recorded_by text REFERENCES "User"(id),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (resident_id, id_type, reference_key)
);
CREATE INDEX hms_resident_identity_lookup ON hms_resident_identity (id_type, reference_key);

-- Not unique: older records may already share a reference and need review.
INSERT INTO hms_resident_identity (resident_id, id_type, reference)
SELECT "residentId", "identificationType", btrim("identificationNumber") FROM "ResidentDocument"
WHERE "residentId" IS NOT NULL AND kind = 'IDENTIFICATION' AND "identificationType" IS NOT NULL
  AND length(btrim("identificationNumber")) BETWEEN 1 AND 60 AND hms_identity_key("identificationNumber") <> ''
ON CONFLICT DO NOTHING;

-- One row per pair of residents a staff member confirmed are different people.
CREATE TABLE hms_duplicate_review (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  resident_id text NOT NULL REFERENCES "Resident"(id),
  other_id text NOT NULL REFERENCES "Resident"(id),
  matched_on text[] NOT NULL CHECK (cardinality(matched_on) > 0),
  reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 5 AND 500),
  actor_id text NOT NULL REFERENCES "User"(id),
  reviewed_at timestamptz NOT NULL DEFAULT now(),
  CHECK (resident_id <> other_id)
);
CREATE INDEX hms_duplicate_review_pair
  ON hms_duplicate_review (least(resident_id, other_id), greatest(resident_id, other_id));

CREATE FUNCTION hms_protect_duplicate_review() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Duplicate reviews are append-only';
END $$;
CREATE TRIGGER hms_duplicate_review_append_only BEFORE UPDATE OR DELETE ON hms_duplicate_review
  FOR EACH ROW EXECUTE FUNCTION hms_protect_duplicate_review();
