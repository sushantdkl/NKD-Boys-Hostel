"use client";

import { contactPhone } from "@/server/inquiries/rules";
import { Glyph } from "@/components/admin/Glyph";
import React, { useMemo, useState, useTransition } from "react";
import {
  Badge,
  Button,
  ConfirmDialog,
  DetailList,
  Field,
  FileDrop,
  FormRow,
  Input,
  Modal,
  RadioGroup,
  SectionTitle,
  Select,
  StepRail,
  SuccessPanel,
  Textarea,
  Toggle,
} from "@/components/admin/ui";
import { DuplicateReview, resolutionFor } from "./DuplicateReview";
import { exactMoney, money } from "@/lib/format";
import {
  admitResidentAction,
  findMatchesAction,
  previewAdmissionAction,
  uploadDocumentAction,
} from "@/server/actions/residents";

/* ==========================================================================
   ADMISSION WIZARD

   Ten steps, one transaction. Nothing is written until the final commit, so
   abandoning the wizard leaves no trace and a failure part-way through cannot
   produce a half-admitted resident holding a bed.

   Client-side validation here is for immediate feedback only. The server
   re-validates the entire payload with `admissionSchema` before it writes.
   ========================================================================== */

const STEPS = [
  "Personal",
  "Address",
  "Guardian",
  "Documents",
  "Allocation",
  "Meals",
  "Stay",
  "Preview",
  "Billing",
  "Done",
];

const PROVINCES = ["Koshi", "Madhesh", "Bagmati", "Gandaki", "Lumbini", "Karnali", "Sudurpashchim"];
const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

const ID_TYPES = [
  { value: "CITIZENSHIP", label: "Citizenship" },
  { value: "PASSPORT", label: "Passport" },
  { value: "NATIONAL_ID", label: "National ID" },
  { value: "DRIVING_LICENSE", label: "Driving licence" },
  { value: "VOTER_ID", label: "Voter ID" },
  { value: "COLLEGE_ID", label: "College ID" },
  { value: "BIRTH_CERTIFICATE", label: "Birth certificate" },
  { value: "OTHER", label: "Other" },
];

const emptyAddress = () => ({
  country: "Nepal",
  province: "Bagmati",
  district: "",
  municipality: "",
  ward: "",
  tole: "",
  houseNumber: "",
  landmark: "",
  postalCode: "",
});

const today = () => new Date().toISOString().slice(0, 10);

function initialState(inquiry) {
  return {
    personal: {
      fullName: inquiry?.fullName ?? "",
      type: "LONG_STAY",
      gender: "MALE",
      dateOfBirth: "",
      bloodGroup: "",
      nationality: "Nepali",
      phone: inquiry?.phone ?? "",
      alternatePhone: "",
      email: "",
      emergencyContactName: "",
      emergencyContactPhone: "",
      emergencyContactRelation: "",
      institutionName: "",
      institutionCourse: "",
      institutionYear: "",
      institutionPhone: "",
      photoFileId: "",
      notes: "",
    },
    addresses: { permanent: emptyAddress(), current: emptyAddress(), currentSameAsPermanent: true },
    guardian: {
      fullName: "",
      relation: "",
      phone: "",
      alternatePhone: "",
      email: "",
      occupation: "",
      identificationType: "CITIZENSHIP",
      identificationNumber: "",
    },
    identification: {
      identificationType: "CITIZENSHIP",
      identificationNumber: "",
      issuedDate: "",
      issuedDistrict: "",
      expiryDate: "",
      documentFileIds: [],
    },
    allocation: { hostelId: "", bedId: "" },
    meals: {
      mealPlanId: "",
      optOutBreakfast: false,
      optOutLunch: false,
      optOutSnacks: false,
      optOutDinner: false,
    },
    stay: {
      admissionDate: today(),
      plannedEndDate: "",
      monthlyRent: "",
      securityDeposit: "",
      admissionFee: "0.00",
      billingDay: 1,
      agreementNotes: "",
      agreementFileId: "",
    },
    billing: { type: "ONE_SHOT", installmentCount: 1, firstDueDate: today(), amounts: [] },
  };
}

export default function AdmissionWizard({ open, onClose, beds, mealPlans, hostels, onAdmitted, inquiry }) {
  const [step, setStep] = useState(0);
  const [data, setData] = useState(() => initialState(inquiry));
  const [error, setError] = useState(null);
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [photoName, setPhotoName] = useState(null);
  const [docNames, setDocNames] = useState([]);
  const [uploading, setUploading] = useState(null);
  const [review, setReview] = useState(null);
  const [pending, startTransition] = useTransition();

  /* A review only counts for the details it was run against. Editing the phone,
     email or document afterwards asks for a new check. */
  const identity = {
    personal: { phone: data.personal.phone, alternatePhone: data.personal.alternatePhone, email: data.personal.email },
    identification: {
      identificationType: data.identification.identificationType,
      identificationNumber: data.identification.identificationNumber,
    },
  };
  const identityKey = JSON.stringify(identity);
  const activeReview = review?.key === identityKey ? review : null;
  const resolution = activeReview && resolutionFor(activeReview);

  const set = (section, patch) => setData((d) => ({ ...d, [section]: { ...d[section], ...patch } }));

  const selectedBed = useMemo(() => beds.find((b) => b.id === data.allocation.bedId) ?? null, [beds, data.allocation.bedId]);
  const selectedPlan = useMemo(
    () => mealPlans.find((p) => p.id === data.meals.mealPlanId) ?? null,
    [mealPlans, data.meals.mealPlanId]
  );

  /* Choosing a bed fills in the commercials from its room type, which the
     operator can then override on the Stay step. */
  function chooseBed(bedId) {
    const bed = beds.find((b) => b.id === bedId);
    set("allocation", { bedId, hostelId: hostels[0]?.id ?? "" });
    if (bed) {
      set("stay", { monthlyRent: bed.monthlyRent, securityDeposit: bed.securityDeposit });
    }
  }

  async function upload(file, kind, onDone) {
    setUploading(kind);
    const body = new FormData();
    body.set("file", file);
    body.set("kind", kind);
    const res = await uploadDocumentAction(body);
    setUploading(null);
    if (res.ok) onDone(res.data);
    else setError(res.error);
  }

  function toPayload() {
    const clean = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== "" && v != null));
    return {
      inquiry: inquiry && { id: inquiry.id, version: inquiry.version, requestId: inquiry.requestId },
      resolution: resolution || undefined,
      personal: clean(data.personal),
      addresses: {
        permanent: clean(data.addresses.permanent),
        current: clean(data.addresses.currentSameAsPermanent ? data.addresses.permanent : data.addresses.current),
        currentSameAsPermanent: data.addresses.currentSameAsPermanent,
      },
      guardian: clean(data.guardian),
      identification: { ...clean(data.identification), documentFileIds: data.identification.documentFileIds },
      allocation: data.allocation,
      meals: data.meals,
      stay: clean(data.stay),
      billing: {
        type: data.billing.type,
        installmentCount: data.billing.type === "ONE_SHOT" ? 1 : data.billing.installmentCount,
        firstDueDate: data.billing.firstDueDate,
        amounts: [],
      },
    };
  }

  function checkIdentity() {
    if (resolution) {
      setStep(4);
      return;
    }
    setError(null);
    startTransition(async () => {
      const res = await findMatchesAction(identity);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setReview({ key: identityKey, matches: res.data, choice: "", reason: "" });
      if (res.data.length === 0) setStep(4);
    });
  }

  function goPreview() {
    setError(null);
    startTransition(async () => {
      const res = await previewAdmissionAction(toPayload());
      if (res.ok) {
        setPreview(res.data);
        setStep(7);
      } else {
        setError(res.error);
      }
    });
  }

  function refreshBillingPreview(next) {
    setError(null);
    startTransition(async () => {
      const payload = toPayload();
      payload.billing = {
        type: next.type,
        installmentCount: next.type === "ONE_SHOT" ? 1 : next.installmentCount,
        firstDueDate: next.firstDueDate,
        amounts: [],
      };
      const res = await previewAdmissionAction(payload);
      if (res.ok) setPreview(res.data);
      else setError(res.error);
    });
  }

  function commit() {
    setError(null);
    startTransition(async () => {
      const res = await admitResidentAction(toPayload());
      if (res.ok) {
        setResult(res.data);
        setStep(9);
        onAdmitted?.();
      } else {
        if (res.error.code === "DUPLICATE_REVIEW") {
          setReview(null);
          setStep(3);
        }
        setError(res.error);
      }
    });
  }

  function reset() {
    setStep(0);
    setData(initialState());
    setPreview(null);
    setResult(null);
    setError(null);
    setPhotoName(null);
    setDocNames([]);
    setReview(null);
  }

  function requestClose() {
    if (result) {
      reset();
      onClose();
      return;
    }
    /* Anything typed is lost on cancel, so confirm before discarding it. */
    setConfirmCancel(true);
  }

  const stepValid = validateStep(step, data, selectedBed);

  return (
    <>
      <Modal
        open={open}
        onClose={requestClose}
        title={result ? "Admission complete" : "Admit a resident"}
        subtitle={result ? undefined : `Step ${step + 1} of ${STEPS.length - 1} — ${STEPS[step]}`}
        width="max-w-3xl"
        footer={
          result ? (
            <>
              <Button
                variant="outline"
                onClick={() => {
                  reset();
                }}
              >
                Admit another
              </Button>
              <Button
                onClick={() => {
                  reset();
                  onClose();
                }}
              >
                Done
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={step === 0 ? requestClose : () => setStep((s) => s - 1)} disabled={pending}>
                {step === 0 ? "Cancel" : "Back"}
              </Button>
              {step === 6 && (
                <Button onClick={goPreview} disabled={!stepValid || pending}>
                  {pending ? "Pricing…" : "Preview"}
                </Button>
              )}
              {step === 7 && <Button onClick={() => setStep(8)}>Set up payment</Button>}
              {step === 8 && (
                <Button onClick={commit} disabled={pending}>
                  {pending ? "Admitting…" : "Confirm admission"}
                </Button>
              )}
              {step < 6 && (
                <Button
                  onClick={step === 3 ? checkIdentity : () => setStep((s) => s + 1)}
                  disabled={!stepValid || pending || (step === 3 && Boolean(activeReview) && !resolution)}
                >
                  {step === 3 && pending ? "Checking…" : "Continue"}
                </Button>
              )}
            </>
          )
        }
      >
        {!result && <StepRail steps={STEPS.slice(0, 9)} current={step} onJump={(i) => i < step && setStep(i)} />}

        {error && (
          <div role="alert" className="mt-4 rounded-lg bg-bad-soft px-3 py-2.5 text-xs leading-relaxed text-bad">
            <p className="flex items-start gap-2 font-semibold">
              <Glyph className="glyph-CircleAlert mt-0.5" />
              {error.message}
            </p>
            {error.fields && (
              <ul className="mt-1.5 ml-5 list-disc space-y-0.5">
                {Object.entries(error.fields).map(([field, messages]) => (
                  <li key={field}>
                    <span className="font-medium">{field.split(".").pop()}</span>: {messages.join(" ")}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="mt-5">
          {/* ---------- 1. personal ---------- */}
          {step === 0 && (
            <div className="space-y-4">
              <SectionTitle title="Personal information" />
              <FormRow cols={2}>
                <Field label="Full name" required>
                  <Input
                    value={data.personal.fullName}
                    onChange={(e) => set("personal", { fullName: e.target.value })}
                    placeholder="e.g. Sujan Shrestha"
                    autoFocus
                  />
                </Field>
                <Field label="Resident type" required>
                  <Select
                    value={data.personal.type}
                    onChange={(v) => set("personal", { type: v })}
                    options={[
                      { value: "LONG_STAY", label: "Long-stay resident" },
                      { value: "SHORT_STAY_GUEST", label: "Short-stay guest" },
                    ]}
                  />
                </Field>
              </FormRow>
              <FormRow cols={3}>
                <Field label="Gender">
                  <Select
                    value={data.personal.gender}
                    onChange={(v) => set("personal", { gender: v })}
                    options={[
                      { value: "MALE", label: "Male" },
                      { value: "FEMALE", label: "Female" },
                      { value: "OTHER", label: "Other" },
                    ]}
                  />
                </Field>
                <Field label="Date of birth">
                  <DateInput value={data.personal.dateOfBirth} onChange={(v) => set("personal", { dateOfBirth: v })} />
                </Field>
                <Field label="Blood group">
                  <Select
                    value={data.personal.bloodGroup}
                    onChange={(v) => set("personal", { bloodGroup: v })}
                    options={[{ value: "", label: "Not recorded" }, ...BLOOD_GROUPS.map((g) => ({ value: g, label: g }))]}
                  />
                </Field>
              </FormRow>
              <FormRow cols={3}>
                <Field label="Mobile" required hint="Nepal mobile or international number with + and country code">
                  <Input
                    value={data.personal.phone}
                    onChange={(e) => set("personal", { phone: e.target.value })}
                    placeholder="9841234567"
                    inputMode="tel"
                  />
                </Field>
                <Field label="Alternate mobile">
                  <Input
                    value={data.personal.alternatePhone}
                    onChange={(e) => set("personal", { alternatePhone: e.target.value })}
                    inputMode="tel"
                  />
                </Field>
                <Field label="Email">
                  <Input
                    type="email"
                    value={data.personal.email}
                    onChange={(e) => set("personal", { email: e.target.value })}
                  />
                </Field>
              </FormRow>

              <SectionTitle title="Emergency contact" />
              <FormRow cols={3}>
                <Field label="Name">
                  <Input
                    value={data.personal.emergencyContactName}
                    onChange={(e) => set("personal", { emergencyContactName: e.target.value })}
                  />
                </Field>
                <Field label="Mobile">
                  <Input
                    value={data.personal.emergencyContactPhone}
                    onChange={(e) => set("personal", { emergencyContactPhone: e.target.value })}
                    inputMode="tel"
                  />
                </Field>
                <Field label="Relationship">
                  <Input
                    value={data.personal.emergencyContactRelation}
                    onChange={(e) => set("personal", { emergencyContactRelation: e.target.value })}
                    placeholder="e.g. Uncle"
                  />
                </Field>
              </FormRow>

              <SectionTitle title="College or workplace" />
              <FormRow cols={2}>
                <Field label="Institution">
                  <Input
                    value={data.personal.institutionName}
                    onChange={(e) => set("personal", { institutionName: e.target.value })}
                    placeholder="e.g. Tribhuvan University"
                  />
                </Field>
                <Field label="Course or role">
                  <Input
                    value={data.personal.institutionCourse}
                    onChange={(e) => set("personal", { institutionCourse: e.target.value })}
                    placeholder="e.g. BSc CSIT"
                  />
                </Field>
              </FormRow>

              <Field label="Photograph" hint="JPG, PNG or WebP">
                <FileDrop
                  label="Choose a photo"
                  hint="JPG, PNG or WebP, up to 15 MB"
                  accept="image/jpeg,image/png,image/webp"
                  fileName={photoName}
                  busy={uploading === "RESIDENT_PHOTO"}
                  onSelect={(file) =>
                    upload(file, "RESIDENT_PHOTO", (f) => {
                      set("personal", { photoFileId: f.id });
                      setPhotoName(f.name);
                    })
                  }
                  onClear={() => {
                    set("personal", { photoFileId: "" });
                    setPhotoName(null);
                  }}
                />
              </Field>
            </div>
          )}

          {/* ---------- 2. addresses ---------- */}
          {step === 1 && (
            <div className="space-y-4">
              <SectionTitle title="Permanent address" subtitle="Province, district, municipality, ward, tole" />
              <AddressFields
                value={data.addresses.permanent}
                onChange={(patch) =>
                  setData((d) => ({
                    ...d,
                    addresses: { ...d.addresses, permanent: { ...d.addresses.permanent, ...patch } },
                  }))
                }
              />

              <div className="border-t border-line pt-4">
                <Toggle
                  checked={data.addresses.currentSameAsPermanent}
                  onChange={(v) =>
                    setData((d) => ({ ...d, addresses: { ...d.addresses, currentSameAsPermanent: v } }))
                  }
                  label="Current address is the same as permanent"
                  hint="Untick to record a different address where they live now"
                />
              </div>

              {!data.addresses.currentSameAsPermanent && (
                <>
                  <SectionTitle title="Current address" />
                  <AddressFields
                    value={data.addresses.current}
                    onChange={(patch) =>
                      setData((d) => ({
                        ...d,
                        addresses: { ...d.addresses, current: { ...d.addresses.current, ...patch } },
                      }))
                    }
                  />
                </>
              )}
            </div>
          )}

          {/* ---------- 3. guardian ---------- */}
          {step === 2 && (
            <div className="space-y-4">
              <SectionTitle
                title="Guardian details"
                subtitle="The person who signs the agreement and receives billing notices"
              />
              <FormRow cols={2}>
                <Field label="Full name" required>
                  <Input value={data.guardian.fullName} onChange={(e) => set("guardian", { fullName: e.target.value })} />
                </Field>
                <Field label="Relationship" required>
                  <Input
                    value={data.guardian.relation}
                    onChange={(e) => set("guardian", { relation: e.target.value })}
                    placeholder="e.g. Father"
                  />
                </Field>
              </FormRow>
              <FormRow cols={3}>
                <Field label="Mobile" required>
                  <Input
                    value={data.guardian.phone}
                    onChange={(e) => set("guardian", { phone: e.target.value })}
                    placeholder="9841234567"
                    inputMode="tel"
                  />
                </Field>
                <Field label="Alternate mobile">
                  <Input
                    value={data.guardian.alternatePhone}
                    onChange={(e) => set("guardian", { alternatePhone: e.target.value })}
                    inputMode="tel"
                  />
                </Field>
                <Field label="Occupation">
                  <Input
                    value={data.guardian.occupation}
                    onChange={(e) => set("guardian", { occupation: e.target.value })}
                  />
                </Field>
              </FormRow>
              <FormRow cols={3}>
                <Field label="Email">
                  <Input type="email" value={data.guardian.email} onChange={(e) => set("guardian", { email: e.target.value })} />
                </Field>
                <Field label="ID type">
                  <Select
                    value={data.guardian.identificationType}
                    onChange={(v) => set("guardian", { identificationType: v })}
                    options={ID_TYPES}
                  />
                </Field>
                <Field label="ID number">
                  <Input
                    value={data.guardian.identificationNumber}
                    onChange={(e) => set("guardian", { identificationNumber: e.target.value })}
                    placeholder="e.g. 12-34-56-78901"
                  />
                </Field>
              </FormRow>
            </div>
          )}

          {/* ---------- 4. identification ---------- */}
          {step === 3 && (
            <div className="space-y-4">
              <SectionTitle
                title="Identification"
                subtitle="Citizenship, passport or another accepted document. No Aadhaar."
              />
              <FormRow cols={2}>
                <Field label="Document type" required>
                  <Select
                    value={data.identification.identificationType}
                    onChange={(v) => set("identification", { identificationType: v })}
                    options={ID_TYPES}
                  />
                </Field>
                <Field label="Document number" required>
                  <Input
                    value={data.identification.identificationNumber}
                    onChange={(e) => set("identification", { identificationNumber: e.target.value })}
                    placeholder="e.g. 12-34-56-78901"
                  />
                </Field>
              </FormRow>
              <FormRow cols={3}>
                <Field label="Issued on">
                  <DateInput
                    value={data.identification.issuedDate}
                    onChange={(v) => set("identification", { issuedDate: v })}
                  />
                </Field>
                <Field label="Issued district">
                  <Input
                    value={data.identification.issuedDistrict}
                    onChange={(e) => set("identification", { issuedDistrict: e.target.value })}
                    placeholder="e.g. Kathmandu"
                  />
                </Field>
                <Field label="Expires on" hint="Passports only">
                  <DateInput
                    value={data.identification.expiryDate}
                    onChange={(v) => set("identification", { expiryDate: v })}
                  />
                </Field>
              </FormRow>

              <Field label="Scans or photos of the document" hint="Uploaded now, verified later under Documents & KYC">
                <FileDrop
                  label="Add a document"
                  busy={uploading === "IDENTIFICATION"}
                  onSelect={(file) =>
                    upload(file, "IDENTIFICATION", (f) => {
                      /* Functional updates on BOTH lists. Reading
                         `data.identification` here would capture the value from
                         the render that created this callback, so two uploads
                         finishing close together would drop the first id while
                         still keeping its name - leaving the two lists out of
                         step and making "Remove" delete the wrong document. */
                      setData((d) => ({
                        ...d,
                        identification: {
                          ...d.identification,
                          documentFileIds: [...d.identification.documentFileIds, f.id],
                        },
                      }));
                      setDocNames((n) => [...n, f.name]);
                    })
                  }
                />
              </Field>

              {docNames.length > 0 && (
                <ul className="space-y-1.5">
                  {docNames.map((name, i) => (
                    <li
                      key={`${name}-${i}`}
                      className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <Glyph className="glyph-Paperclip text-faint" />
                        <span className="truncate text-ink">{name}</span>
                      </span>
                      <button
                        type="button"
                        className="flex-none text-muted transition hover:text-bad"
                        onClick={() => {
                          setDocNames((n) => n.filter((_, idx) => idx !== i));
                          setData((d) => ({
                            ...d,
                            identification: {
                              ...d.identification,
                              documentFileIds: d.identification.documentFileIds.filter((_, idx) => idx !== i),
                            },
                          }));
                        }}
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {activeReview?.matches.length > 0 && <DuplicateReview review={activeReview} onChange={setReview} />}
            </div>
          )}

          {/* ---------- 5. allocation ---------- */}
          {step === 4 && (
            <div className="space-y-4">
              <SectionTitle title="Room and bed" subtitle="Only beds that are genuinely free are listed" />
              {beds.length === 0 ? (
                <p className="rounded-lg bg-warn-soft px-3 py-3 text-xs leading-relaxed text-warn">
                  <Glyph className="glyph-TriangleAlert mr-1.5" />
                  There are no assignable beds. Every bed is occupied, out of service or awaiting maintenance.
                </p>
              ) : (
                <>
                  <Field label="Available beds" required>
                    <Select
                      value={data.allocation.bedId}
                      onChange={chooseBed}
                      options={[
                        { value: "", label: "Choose a bed…" },
                        ...beds.map((b) => ({
                          value: b.id,
                          label: `Room ${b.roomNumber} · Bed ${b.label} — ${b.roomTypeName} — ${money(b.monthlyRent)}/mo`,
                        })),
                      ]}
                    />
                  </Field>

                  {selectedBed && (
                    <div className="rounded-xl border border-line bg-surface-2 p-4">
                      <DetailList
                        cols={2}
                        items={[
                          { label: "Room", value: selectedBed.roomNumber },
                          { label: "Bed", value: selectedBed.label },
                          { label: "Floor", value: selectedBed.floorName },
                          { label: "Type", value: selectedBed.roomTypeName },
                          { label: "Rent", value: `${money(selectedBed.monthlyRent)}/month` },
                          { label: "Deposit", value: money(selectedBed.securityDeposit) },
                        ]}
                      />
                      {selectedBed.status !== "AVAILABLE" && (
                        <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-warn">
                          <Glyph className="glyph-BrushCleaning mt-0.5" />
                          This bed is currently marked {selectedBed.status.toLowerCase().replace(/_/g, " ")}. It will be
                          allocated anyway — queue a clean before the resident moves in.
                        </p>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* ---------- 6. meals ---------- */}
          {step === 5 && (
            <div className="space-y-4">
              <SectionTitle title="Meal plan" subtitle="Charged monthly alongside rent" />
              <RadioGroup
                stacked
                value={data.meals.mealPlanId}
                onChange={(v) => set("meals", { mealPlanId: v })}
                options={[
                  { value: "", label: "No meal plan", hint: "The resident arranges their own food." },
                  ...mealPlans.map((p) => ({
                    value: p.id,
                    label: `${p.name} — ${money(p.monthlyCharge)}/month`,
                    hint: [
                      p.includesBreakfast && "breakfast",
                      p.includesLunch && "lunch",
                      p.includesSnacks && "snacks",
                      p.includesDinner && "dinner",
                    ]
                      .filter(Boolean)
                      .join(", "),
                  })),
                ]}
              />

              {selectedPlan && (
                <div className="border-t border-line pt-4">
                  <p className="mb-2 text-xs font-semibold text-ink-2">Skip any sittings?</p>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[
                      ["optOutBreakfast", "Breakfast", selectedPlan.includesBreakfast],
                      ["optOutLunch", "Lunch", selectedPlan.includesLunch],
                      ["optOutSnacks", "Snacks", selectedPlan.includesSnacks],
                      ["optOutDinner", "Dinner", selectedPlan.includesDinner],
                    ]
                      .filter(([, , included]) => included)
                      .map(([key, label]) => (
                        <label key={key} className="flex items-center gap-2 text-xs font-medium text-ink-2">
                          <input
                            type="checkbox"
                            checked={data.meals[key]}
                            onChange={(e) => set("meals", { [key]: e.target.checked })}
                          />
                          Skip {label.toLowerCase()}
                        </label>
                      ))}
                  </div>
                  <p className="mt-2 text-caption leading-relaxed text-muted">
                    Skipping a sitting is recorded on the subscription. The monthly charge is unchanged unless the plan
                    itself changes.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* ---------- 7. stay ---------- */}
          {step === 6 && (
            <div className="space-y-4">
              <SectionTitle title="Stay and agreement" subtitle="These figures are locked onto the stay when you admit" />
              <FormRow cols={3}>
                <Field label="Admission date" required>
                  <DateInput value={data.stay.admissionDate} onChange={(v) => set("stay", { admissionDate: v })} />
                </Field>
                <Field label="Planned end date" hint="Leave blank for open-ended">
                  <DateInput value={data.stay.plannedEndDate} onChange={(v) => set("stay", { plannedEndDate: v })} />
                </Field>
                <Field label="Rent due day" hint="Day of month, 1-28">
                  <Input
                    type="number"
                    min="1"
                    max="28"
                    value={data.stay.billingDay}
                    onChange={(e) => set("stay", { billingDay: Number(e.target.value) })}
                  />
                </Field>
              </FormRow>
              <FormRow cols={3}>
                <Field label="Monthly rent" required hint="NPR">
                  <Input value={data.stay.monthlyRent} onChange={(e) => set("stay", { monthlyRent: e.target.value })} />
                </Field>
                <Field label="Security deposit" hint="Refundable">
                  <Input
                    value={data.stay.securityDeposit}
                    onChange={(e) => set("stay", { securityDeposit: e.target.value })}
                  />
                </Field>
                <Field label="Admission fee" hint="One-off, non-refundable">
                  <Input value={data.stay.admissionFee} onChange={(e) => set("stay", { admissionFee: e.target.value })} />
                </Field>
              </FormRow>
              <Field label="Agreement notes">
                <Textarea
                  rows={3}
                  value={data.stay.agreementNotes}
                  onChange={(e) => set("stay", { agreementNotes: e.target.value })}
                  placeholder="House rules acknowledged, notice period, anything agreed verbally."
                />
              </Field>
            </div>
          )}

          {/* ---------- 8. preview ---------- */}
          {step === 7 && preview && (
            <div className="space-y-4">
              <SectionTitle title="Preview" subtitle="Nothing has been saved yet" />
              <DetailList
                cols={2}
                items={[
                  { label: "Resident", value: data.personal.fullName },
                  { label: "Mobile", value: data.personal.phone },
                  { label: "Room / bed", value: `${preview.room} · ${preview.bedLabel}` },
                  { label: "Room type", value: preview.roomType },
                  { label: "Guardian", value: `${data.guardian.fullName} (${data.guardian.relation})` },
                  { label: "Meal plan", value: preview.mealPlanName ?? "None" },
                  { label: "Admission date", value: data.stay.admissionDate },
                  { label: "Monthly from next cycle", value: money(preview.monthlyRecurring) },
                ]}
              />

              <div className="rounded-xl border border-line">
                <p className="border-b border-line px-4 py-2.5 text-xs font-semibold text-ink-2">Opening invoice</p>
                <ul className="divide-y divide-line">
                  {preview.items.map((item, i) => (
                    <li key={i} className="flex items-center justify-between gap-3 px-4 py-2.5 text-body">
                      <span className="min-w-0">
                        <span className="block truncate text-ink">{item.description}</span>
                        <Badge tone="slate" className="mt-1">
                          {item.chargeType.toLowerCase().replace(/_/g, " ")}
                        </Badge>
                      </span>
                      <span className="tnum flex-none font-semibold text-ink">{exactMoney(item.lineTotal)}</span>
                    </li>
                  ))}
                </ul>
                <div className="flex items-center justify-between gap-3 border-t border-line bg-surface-2 px-4 py-3">
                  <span className="text-body font-bold text-ink">Total due</span>
                  <span className="tnum text-base font-bold text-ink">{exactMoney(preview.grandTotal)}</span>
                </div>
              </div>
            </div>
          )}

          {/* ---------- 9. billing ---------- */}
          {step === 8 && preview && (
            <div className="space-y-4">
              <SectionTitle title="Payment schedule" subtitle={`Against ${exactMoney(preview.grandTotal)} due`} />

              <RadioGroup
                value={data.billing.type}
                onChange={(v) => {
                  const next = { ...data.billing, type: v, installmentCount: v === "ONE_SHOT" ? 1 : 3 };
                  setData((d) => ({ ...d, billing: next }));
                  refreshBillingPreview(next);
                }}
                options={[
                  { value: "ONE_SHOT", label: "Pay in full" },
                  { value: "INSTALLMENT", label: "Instalments" },
                ]}
              />

              <FormRow cols={2}>
                <Field label="First payment due" required>
                  <DateInput
                    value={data.billing.firstDueDate}
                    onChange={(v) => {
                      const next = { ...data.billing, firstDueDate: v };
                      setData((d) => ({ ...d, billing: next }));
                      refreshBillingPreview(next);
                    }}
                  />
                </Field>
                {data.billing.type === "INSTALLMENT" && (
                  <Field label="Number of instalments" required hint="2 to 24">
                    <Input
                      type="number"
                      min="2"
                      max="24"
                      value={data.billing.installmentCount}
                      onChange={(e) => {
                        const count = Math.max(2, Math.min(24, Number(e.target.value) || 2));
                        const next = { ...data.billing, installmentCount: count };
                        setData((d) => ({ ...d, billing: next }));
                        refreshBillingPreview(next);
                      }}
                    />
                  </Field>
                )}
              </FormRow>

              <div className="rounded-xl border border-line">
                <p className="border-b border-line px-4 py-2.5 text-xs font-semibold text-ink-2">Schedule</p>
                <ul className="divide-y divide-line">
                  {preview.installments.map((inst) => (
                    <li key={inst.sequence} className="flex items-center justify-between gap-3 px-4 py-2.5 text-body">
                      <span className="text-ink">
                        Instalment {inst.sequence} · due {String(inst.dueDate).slice(0, 10)}
                      </span>
                      <span className="tnum font-semibold text-ink">{exactMoney(inst.amount)}</span>
                    </li>
                  ))}
                </ul>
                <div className="flex items-center justify-between gap-3 border-t border-line bg-surface-2 px-4 py-3">
                  <span className="text-body font-bold text-ink">Reconciles to</span>
                  <span className="tnum text-base font-bold text-ok">{exactMoney(preview.grandTotal)}</span>
                </div>
              </div>

              <p className="flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2.5 text-xs leading-relaxed text-muted">
                <Glyph className="glyph-Info mt-0.5 text-brand" />
                Instalments are split so they add up to the invoice total exactly, to the paisa. Any rounding remainder
                lands on the first instalment.
              </p>
            </div>
          )}

          {/* ---------- 10. done ---------- */}
          {result && (
            <SuccessPanel
              title={`${result.resident.fullName} has been ${result.readmitted ? "readmitted" : "admitted"}`}
              message={`Allocated to room ${result.bed.roomNumber}, bed ${result.bed.label}. The opening invoice has been issued.`}
            >
              <div className="mx-auto max-w-sm text-left">
                <DetailList
                  cols={1}
                  items={[
                    { label: "Resident code", value: result.resident.code },
                    { label: "Stay", value: result.stay.code },
                    { label: "Invoice", value: result.invoice.number },
                    { label: "Amount due", value: exactMoney(result.invoice.grandTotal) },
                    {
                      label: "Schedule",
                      value:
                        result.paymentPlan.type === "ONE_SHOT"
                          ? "Payable in full"
                          : `${result.paymentPlan.installments.length} instalments`,
                    },
                  ]}
                />
              </div>
            </SuccessPanel>
          )}
        </div>
      </Modal>

      <ConfirmDialog pending={pending}
        open={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        onConfirm={() => {
          setConfirmCancel(false);
          reset();
          onClose();
        }}
        title="Discard this admission?"
        message="Everything entered so far will be lost. No resident has been created, and no bed has been allocated."
        confirmLabel="Yes, discard it"
        cancelLabel="No, keep going"
      />
    </>
  );
}

/* -------------------------------------------------------------------------- */

function AddressFields({ value, onChange }) {
  return (
    <>
      <FormRow cols={3}>
        <Field label="Province">
          <Select
            value={value.province}
            onChange={(v) => onChange({ province: v })}
            options={PROVINCES.map((p) => ({ value: p, label: p }))}
          />
        </Field>
        <Field label="District">
          <Input value={value.district} onChange={(e) => onChange({ district: e.target.value })} placeholder="e.g. Kathmandu" />
        </Field>
        <Field label="Municipality">
          <Input
            value={value.municipality}
            onChange={(e) => onChange({ municipality: e.target.value })}
            placeholder="e.g. Kathmandu Metropolitan City"
          />
        </Field>
      </FormRow>
      <FormRow cols={3}>
        <Field label="Ward">
          <Input value={value.ward} onChange={(e) => onChange({ ward: e.target.value })} placeholder="e.g. 10" inputMode="numeric" />
        </Field>
        <Field label="Tole">
          <Input value={value.tole} onChange={(e) => onChange({ tole: e.target.value })} placeholder="e.g. New Baneshwor" />
        </Field>
        <Field label="House number">
          <Input value={value.houseNumber} onChange={(e) => onChange({ houseNumber: e.target.value })} />
        </Field>
      </FormRow>
      <Field label="Landmark">
        <Input value={value.landmark} onChange={(e) => onChange({ landmark: e.target.value })} placeholder="e.g. Near the water tank" />
      </Field>
    </>
  );
}

function DateInput({ value, onChange }) {
  return (
    <input
      type="date"
      value={value || ""}
      onChange={(e) => onChange(e.target.value)}
      className="h-control w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink outline-none transition focus:border-brand"
    />
  );
}

/** Client-side gating only. The server re-validates everything before writing. */
function validateStep(step, data, selectedBed) {
  const phoneOk = (p) => contactPhone.safeParse(p).success;

  switch (step) {
    case 0:
      return data.personal.fullName.trim().length >= 2 && phoneOk(data.personal.phone);
    case 1:
      return true;
    case 2:
      return (
        data.guardian.fullName.trim().length >= 2 &&
        data.guardian.relation.trim().length >= 2 &&
        phoneOk(data.guardian.phone)
      );
    case 3:
      return data.identification.identificationNumber.trim().length >= 3;
    case 4:
      return Boolean(selectedBed);
    case 5:
      return true;
    case 6:
      return Boolean(data.stay.admissionDate) && Number(data.stay.monthlyRent) > 0;
    default:
      return true;
  }
}
