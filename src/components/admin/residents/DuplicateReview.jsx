"use client";

import { Badge, Field, RadioGroup, SectionTitle, Textarea } from "@/components/admin/ui";

const REASON = { PHONE: "phone", EMAIL: "email", IDENTITY: "identity document" };
const DIFFERENT = "DIFFERENT";

/** Others besides the chosen profile still need confirming as different people. */
function needsReason({ matches, choice }) {
  return choice === DIFFERENT || (Boolean(choice) && matches.length > 1);
}

/** The decision to send, or null while it is incomplete. No matches needs no decision. */
export function resolutionFor(review) {
  const { matches, choice, reason } = review;
  if (!matches.length) return {};
  if (!choice || (needsReason(review) && reason.trim().length < 5)) return null;
  const residentIds = matches.map((m) => m.id).filter((id) => id !== choice);
  return {
    ...(choice !== DIFFERENT && { residentId: choice }),
    ...(residentIds.length > 0 && { distinct: { residentIds, reason: reason.trim() } }),
  };
}

export function DuplicateReview({ review, onChange }) {
  const { matches, choice, reason } = review;
  const available = matches.filter((m) => !m.barred && !m.openStay);

  return (
    <section aria-label="Possible duplicate residents" className="space-y-4 border-t border-line pt-4">
      <SectionTitle title="Is this a returning resident?" subtitle="These records share details with this admission" />
      <ul className="divide-y divide-line rounded-lg border border-line">
        {matches.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs">
            <span className="min-w-0">
              <span className="block font-semibold text-ink">{m.fullName}</span>
              <span className="text-muted">
                {m.code} · phone ending {m.phoneEnding} · same {m.reasons.map((r) => REASON[r]).join(", ")}
              </span>
            </span>
            <span className="flex flex-wrap gap-1.5">
              {m.openStay && <Badge tone="warn">Currently staying</Badge>}
              {m.barred && <Badge tone="bad">Blocked from readmission</Badge>}
              {m.hasDues && <Badge tone="warn">Has unpaid invoices</Badge>}
            </span>
          </li>
        ))}
      </ul>

      <RadioGroup
        stacked
        value={choice}
        onChange={(value) => onChange({ ...review, choice: value })}
        options={[
          ...available.map((m) => ({
            value: m.id,
            label: `Readmit ${m.fullName} (${m.code})`,
            hint: "Opens a new stay on this record. The recorded name and gender are kept, and contact details are updated.",
          })),
          { value: DIFFERENT, label: "A different person", hint: "Creates a new resident record." },
        ]}
      />

      {needsReason(review) && (
        <Field
          label={choice === DIFFERENT ? "How did you confirm this?" : "How did you rule out the other matches?"}
          required
          hint="Saved with your name in the audit history"
        >
          <Textarea
            rows={2}
            value={reason}
            onChange={(e) => onChange({ ...review, reason: e.target.value })}
            placeholder="e.g. Brothers sharing one phone, checked both citizenship cards"
          />
        </Field>
      )}
    </section>
  );
}
