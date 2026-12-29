"use client";

import dynamic from "next/dynamic";
import { useState, useTransition } from "react";
import { Badge, Button, DataTable, Field, FormRow, Input, Modal, Select, Textarea, Toolbar } from "@/components/admin/ui";
import { saveInquiryAction, searchInquiriesAction } from "@/server/actions/inquiries";
import { statuses, transitions } from "@/server/inquiries/rules";

const AdmissionWizard = dynamic(() => import("./AdmissionWizard"), {
  loading: () => <p role="status">Opening admission form…</p>,
});
const label = value => value[0] + value.slice(1).toLowerCase();
const option = value => ({ label: label(value), value });

export default function InquiriesPanel({ initial, hostel, ownerId, owners, categories, canAssign, beds, mealPlans }) {
  const [queue, setQueue] = useState(initial);
  const [filter, setFilter] = useState({ name: "", status: "" });
  const [draft, setDraft] = useState(null);
  const [admission, setAdmission] = useState(null);
  const [error, setError] = useState(null);
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();

  function edit(row) {
    setError(null);
    setMessage("");
    setDraft({ requestId: crypto.randomUUID(), row, status: row?.status, notes: "" });
  }

  async function load(page) {
    try {
      const response = await searchInquiriesAction({ ...filter, page });
      if (response.ok) setQueue(response.data);
      else setError(response.error);
    } catch {
      setError({ message: "Could not load inquiries. Try searching again." });
    }
  }

  function search(page) {
    setError(null);
    start(() => load(page));
  }

  function save(event) {
    event.preventDefault();
    const input = Object.fromEntries(new FormData(event.currentTarget));
    const row = draft.row;
    const payload = row ? {
      ...input, id: row.id, version: row.version, requestId: draft.requestId, residentCode: input.residentCode || undefined,
    } : {
      ...input, hostelId: hostel.id, requestId: draft.requestId, roomTypeId: input.roomTypeId || undefined,
      expectedStart: input.expectedStart || undefined, consent: input.consent === "on",
    };
    setError(null);
    start(async () => {
      try {
        const result = await saveInquiryAction(payload);
        if (!result.ok) return setError(result.error);
        setDraft(null);
        setMessage(row ? "Inquiry updated." : "Inquiry saved.");
        await load(1);
      } catch {
        setError({ message: "The save could not be confirmed. Retry without changing the form." });
      }
    });
  }

  const row = draft?.row;
  const choices = row && transitions[row.status];
  const editable = !row || Boolean(choices);
  const alert = error && <div role="alert" className="rounded-lg bg-bad-soft p-3 text-sm text-bad">
    <p>{error.message}</p>
    {Object.entries(error.fields ?? {}).map(([field, messages]) => <p key={field}>{field} · {messages.join(" ")}</p>)}
  </div>;

  return (
    <div className="space-y-4">
      <form onSubmit={event => { event.preventDefault(); search(1); }}>
        <Toolbar>
          <Input className="min-w-40 flex-1" type="search" aria-label="Search by name or phone" placeholder="Name or phone"
            maxLength={120} value={filter.name} onChange={event => setFilter({ ...filter, name: event.target.value })} />
          <Select className="max-w-44" aria-label="Inquiry status" value={filter.status}
            options={[{ value: "", label: "All statuses" }, ...statuses.map(option)]}
            onChange={status => setFilter({ ...filter, status })} />
          <Button type="submit" variant="outline" disabled={pending}>Search</Button>
          <Button onClick={() => edit(null)} disabled={pending}>New inquiry</Button>
        </Toolbar>
      </form>
      <p role="status" className="text-sm text-muted">{pending ? "Working…" : message}</p>
      {!draft && alert}
      <DataTable title="Admission inquiries" rows={queue.rows} pageSize={20}
        empty={<p className="p-6 text-sm text-muted">No matching inquiries.</p>}
        columns={[
          { key: "fullName", label: "Applicant", render: item => <><strong>{item.fullName}</strong><p>{item.phone}</p></> },
          { key: "status", label: "Status", render: item => <Badge>{label(item.status)}</Badge> },
          { key: "expectedStart", label: "Expected start", render: item => item.expectedStart || "Undecided" },
          { key: "category", label: "Room preference", render: item => item.category || "Any" },
          { key: "owner", label: "Owner", render: item => item.owner || "Unassigned" },
          { key: "source", label: "Source" },
          { key: "actions", label: "", sortable: false, render: item =>
            <Button size="sm" variant="outline" onClick={() => edit(item)} disabled={pending}>Review</Button> },
        ]} />
      <Toolbar>
        <Button variant="outline" disabled={pending || queue.page === 1} onClick={() => search(queue.page - 1)}>Previous</Button>
        <span className="text-sm">Page {queue.page}</span>
        <Button variant="outline" disabled={pending || !queue.more} onClick={() => search(queue.page + 1)}>Next</Button>
      </Toolbar>
      {draft && <Modal open title={row?.fullName ?? "New inquiry"} subtitle={hostel.name}
        onClose={() => { if (!pending && (!editable || window.confirm("Discard unsaved changes?"))) { setDraft(null); setError(null); } }}>
        <form onSubmit={save} className="space-y-4">
          {row ? <>
            <p className="text-sm">{row.phone} · {row.source} · {label(row.status)}</p>
            <p className="text-xs text-muted">Consent recorded {row.consentedAt} UTC</p>
            {row.code && <p>Linked resident · {row.code}</p>}
            <details>
              <summary className="cursor-pointer text-sm font-semibold">Recent history and notes</summary>
              <ol className="mt-3 space-y-3">
                {row.history.map(entry => <li key={entry.version} className="text-sm">
                  <strong>{label(entry.status)}</strong> · {entry.actor ?? "Website"} · {entry.createdAt} UTC
                  <p className="text-xs text-muted">Owner · {entry.owner ?? "Unassigned"}</p>
                  <p className="whitespace-pre-wrap break-words">{entry.notes}</p>
                </li>)}
              </ol>
            </details>
            {choices?.includes("CONVERTED") && canAssign && <Button variant="outline" disabled={pending}
              onClick={() => { setAdmission({ ...row, requestId: draft.requestId }); setDraft(null); setError(null); }}>
              Start new admission
            </Button>}
            {editable && <Field label="Next status" required>
              <Select name="status" value={draft.status} onChange={status => setDraft({ ...draft, status })}
                options={[row.status, ...choices].map(option)} />
            </Field>}
            {editable && draft.status === "CONVERTED" && <Field label="Existing resident code" required
              hint="Verify identity first. This links a matching phone and code without creating a stay.">
              <Input name="residentCode" required maxLength={80} />
            </Field>}
          </> : <>
            <FormRow>
              <Field label="Full name" required><Input name="fullName" required minLength={2} maxLength={120} /></Field>
              <Field label="Phone" required><Input name="phone" type="tel" required maxLength={35} /></Field>
              <Field label="Preferred category"><Select name="roomTypeId" options={[
                { value: "", label: "Any room category" }, ...categories.map(c => ({ value: c.id, label: c.name })),
              ]} /></Field>
              <Field label="Expected start"><Input name="expectedStart" type="date" /></Field>
              <Field label="Source" required><Input name="source" required maxLength={80} placeholder="Walk-in, phone, referral" /></Field>
            </FormRow>
            <label className="flex items-center gap-2 text-sm"><input name="consent" type="checkbox" required />
              The applicant agreed to storing their details and receiving follow-up.
            </label>
          </>}
          {editable && <>
            <Field label="Owner" required><Select name="ownerId" required defaultValue={row?.ownerId || ownerId}
              options={owners.map(o => ({ value: o.id, label: o.fullName }))} /></Field>
            <Field label="Notes" required={["DECLINED", "CLOSED"].includes(draft.status)}>
              <Textarea name="notes" value={draft.notes} maxLength={1000}
                onChange={event => setDraft({ ...draft, notes: event.target.value })} />
            </Field>
          </>}
          {alert}
          {editable && <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : draft.status === "CONVERTED" ? "Confirm resident link" : "Save inquiry"}
          </Button>}
        </form>
      </Modal>}
      {admission && <AdmissionWizard open inquiry={admission} hostels={[hostel]} beds={beds} mealPlans={mealPlans}
        onAdmitted={() => search(1)} onClose={() => setAdmission(null)} />}
    </div>
  );
}
