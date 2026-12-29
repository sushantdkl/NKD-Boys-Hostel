"use client";

import { Glyph } from "@/components/admin/Glyph";
import React, { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Avatar,
  Badge,
  Button,
  Card,
  DataTable,
  DetailList,
  Dot,
  Drawer,
  EmptyState,
  Field,
  FileDrop,
  FormRow,
  Input,
  KpiRow,
  MiniStat,
  Modal,
  MonthCalendar,
  RadioGroup,
  SearchInput,
  SectionTitle,
  Select,
  Textarea,
  Timeline,
  Toast,
  Toolbar,
  useToast,
} from "@/components/admin/ui";
import { Can, useCan } from "@/components/admin/ViewerContext";
import { fmtDate } from "@/lib/format";
import {
  cancelLeaveAction,
  correctEventAction,
  decideLeaveAction,
  markOverdueLeaveAction,
  monthCalendarAction,
  recordBulkEventsAction,
  recordEventAction,
  recordLeaveReturnAction,
  requestLeaveAction,
  residentAttendanceAction,
} from "@/server/actions/attendance";
import { uploadDocumentAction } from "@/server/actions/residents";

/* ==========================================================================
   ATTENDANCE & LEAVE

   Every control here APPENDS. There is no edit button on a movement, because
   the record is not editable - a mistake is corrected by adding a correction
   that supersedes it, and both stay visible.
   ========================================================================== */

const STATE = {
  IN: { tone: "ok", label: "In house" },
  OUT: { tone: "warn", label: "Out" },
  ON_LEAVE: { tone: "info", label: "On leave" },
  UNKNOWN: { tone: "slate", label: "Not recorded" },
};

const LEAVE_TONE = {
  REQUESTED: "warn",
  APPROVED: "info",
  IN_PROGRESS: "info",
  COMPLETED: "ok",
  REJECTED: "bad",
  CANCELLED: "slate",
  OVERDUE: "bad",
};

const FILTERS = [
  { value: "ALL", label: "All" },
  { value: "IN", label: "In" },
  { value: "OUT", label: "Out" },
  { value: "ON_LEAVE", label: "Leave" },
];

const nowLocal = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const today = () => new Date().toISOString().slice(0, 10);

export default function AttendancePanel({ board, summary, feed, leaves, residents }) {
  const router = useRouter();
  const [filter, setFilter] = useState("ALL");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState([]);
  const [batch, setBatch] = useState(null);
  const [batchError, setBatchError] = useState("");

  function reviewBatch(type) {
    setBatchError("");
    setBatch({ residentIds: selected, type, occurredAt: new Date().toISOString() });
  }

  function confirmBatch() {
    setBatchError("");
    startTransition(async () => {
      try {
        const result = await recordBulkEventsAction(batch);
        if (!result.ok) {
          setBatchError(result.error.message);
          return;
        }
        setSelected([]);
        setBatch(null);
        pushToast({ tone: "ok", message: `Recorded ${result.data.count} attendance entries.` });
        router.refresh();
      } catch {
        setBatchError("Save could not be confirmed. Retry this batch to check the original result.");
      }
    });
  }
  const [detail, setDetail] = useState(null);
  const [requesting, setRequesting] = useState(false);
  const [returning, setReturning] = useState(null);
  const [correcting, setCorrecting] = useState(null);
  const [pending, startTransition] = useTransition();
  const [toast, pushToast] = useToast();

  const canRecord = useCan("attendance.event.record");

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return board.filter((r) => {
      if (filter !== "ALL" && r.state !== filter) return false;
      if (!needle) return true;
      return (
        r.fullName.toLowerCase().includes(needle) ||
        r.code.toLowerCase().includes(needle) ||
        (r.roomNumber ?? "").toLowerCase().includes(needle)
      );
    });
  }, [board, filter, query]);

  const pendingLeave = leaves.filter((l) => l.status === "REQUESTED");
  const overdueLeave = leaves.filter((l) => l.overdue);

  function mark(residentIds, type) {
    startTransition(async () => {
      const result = await recordEventAction({ residentId: residentIds[0], type, occurredAt: new Date().toISOString() });
      if (result.ok) {
        pushToast({
          tone: "ok",
          message: `${residentIds.length} resident${residentIds.length === 1 ? "" : "s"} marked ${type === "IN" ? "in" : "out"}.`,
        });
        setSelected([]);
        router.refresh();
      } else {
        pushToast({ tone: "bad", message: result.error.message });
      }
    });
  }

  async function openResident(residentId) {
    setDetail({ loading: true });
    const result = await residentAttendanceAction(residentId);
    if (result.ok) setDetail(result.data);
    else {
      setDetail(null);
      pushToast({ tone: "bad", message: result.error.message });
    }
  }

  function decide(leave, decision) {
    startTransition(async () => {
      const result = await decideLeaveAction({ leaveRequestId: leave.id, decision });
      if (result.ok) {
        pushToast({ tone: decision === "APPROVED" ? "ok" : "bad", message: `Leave ${decision.toLowerCase()}.` });
        router.refresh();
      } else {
        pushToast({ tone: "bad", message: result.error.message });
      }
    });
  }

  const columns = [
    {
      key: "select",
      label: "",
      render: (row) => (
        <input
          type="checkbox"
          checked={selected.includes(row.id)}
          onChange={(e) =>
            setSelected((s) => (e.target.checked ? [...s, row.id] : s.filter((id) => id !== row.id)))
          }
          onClick={(e) => e.stopPropagation()}
          aria-label={`Select ${row.fullName}`}
        />
      ),
    },
    {
      key: "fullName",
      label: "Resident",
      render: (row) => (
        <div className="flex items-center gap-2.5">
          <Avatar name={row.fullName} size="sm" tone={row.state === "IN" ? "brand" : "dark"} />
          <div className="min-w-0">
            <span className="block truncate font-semibold text-ink">{row.fullName}</span>
            <span className="block truncate text-xs text-muted">
              {row.code}
              {row.roomNumber && ` · room ${row.roomNumber} ${row.bedLabel}`}
            </span>
          </div>
        </div>
      ),
    },
    {
      key: "state",
      label: "State",
      render: (row) => (
        <span className="flex items-center gap-2">
          <Dot tone={STATE[row.state].tone} pulse={row.state === "IN"} />
          <span className="text-xs font-medium text-ink">{STATE[row.state].label}</span>
          {row.overdue && <Badge tone="bad">overdue</Badge>}
        </span>
      ),
    },
    {
      key: "since",
      label: "Since",
      sortValue: (row) => (row.since ? new Date(row.since).getTime() : 0),
      render: (row) => (
        <span className="text-xs text-muted">{row.since ? fmtDateTime(row.since) : "—"}</span>
      ),
    },
    {
      key: "movementsToday",
      label: "Today",
      render: (row) => (
        <span className="tnum text-xs text-muted">
          {row.movementsToday} movement{row.movementsToday === 1 ? "" : "s"}
        </span>
      ),
    },
    {
      key: "actions",
      label: "",
      render: (row) => (
        <div className="flex justify-end gap-1.5">
          <Can do="attendance.event.record">
            {row.state !== "IN" && (
              <Button size="sm" variant="okOutline" disabled={pending} onClick={() => mark([row.id], "IN")}>
                In
              </Button>
            )}
            {row.state !== "OUT" && row.state !== "ON_LEAVE" && (
              <Button size="sm" variant="outline" disabled={pending} onClick={() => mark([row.id], "OUT")}>
                Out
              </Button>
            )}
            {row.state === "ON_LEAVE" && row.leave && (
              <Button size="sm" variant="outline" onClick={() => setReturning(row.leave)}>
                Returned
              </Button>
            )}
          </Can>
        </div>
      ),
    },
  ];

  return (
    <>
      <KpiRow cols={4}>
        <MiniStat label="In house" value={summary.in} tone="ok" icon="glyph-House" />
        <MiniStat label="Out" value={summary.out} tone="warn" icon="glyph-Footprints" />
        <MiniStat label="On leave" value={summary.onLeave} tone="info" icon="glyph-Briefcase" />
        <MiniStat
          label="Overdue returns"
          value={summary.overdue}
          tone={summary.overdue ? "bad" : "slate"}
          icon="glyph-TriangleAlert"
        />
      </KpiRow>

      {(pendingLeave.length > 0 || overdueLeave.length > 0) && (
        <Card className="mt-4">
          <SectionTitle
            title={pendingLeave.length > 0 ? "Leave awaiting a decision" : "Overdue returns"}
            subtitle="Approving leave that has already started marks the resident away immediately"
          >
            <Can do="attendance.leave.decide">
              <Button
                size="sm"
                variant="ghost"
                icon="glyph-Clock"
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    const result = await markOverdueLeaveAction();
                    if (result.ok) {
                      pushToast({ tone: "ok", message: `${result.data.count} flagged overdue.` });
                      router.refresh();
                    }
                  })
                }
              >
                Recheck overdue
              </Button>
            </Can>
          </SectionTitle>

          <ul className="divide-y divide-line rounded-xl border border-line">
            {[...pendingLeave, ...overdueLeave.filter((l) => l.status !== "REQUESTED")].map((leave) => (
              <li key={leave.id} className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3">
                <span className="min-w-0">
                  <span className="block truncate text-body font-semibold text-ink">
                    {leave.residentName}
                    <span className="ml-2 font-normal text-muted">{leave.code}</span>
                    {leave.overdue && <Badge tone="bad" className="ml-2">overdue</Badge>}
                  </span>
                  <span className="block text-xs text-muted">
                    {fmtDate(toIso(leave.fromDate))} – {fmtDate(toIso(leave.toDate))} · {leave.days} day
                    {leave.days === 1 ? "" : "s"}
                  </span>
                  <span className="block text-xs italic text-muted">{leave.reason}</span>
                </span>
                <span className="flex flex-none items-center gap-2">
                  {leave.status === "REQUESTED" ? (
                    <Can do="attendance.leave.decide">
                      <Button size="sm" variant="okOutline" disabled={pending} onClick={() => decide(leave, "APPROVED")}>
                        Approve
                      </Button>
                      <Button size="sm" variant="dangerOutline" disabled={pending} onClick={() => decide(leave, "REJECTED")}>
                        Reject
                      </Button>
                    </Can>
                  ) : (
                    <Can do="attendance.event.record">
                      <Button size="sm" variant="outline" onClick={() => setReturning(leave)}>
                        Record return
                      </Button>
                    </Can>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card padded={false} className="mt-4">
        <DataTable
          title="Attendance"
          rows={visible}
          columns={columns}
          pageSize={25}
          onRowClick={(row) => openResident(row.id)}
          empty={
            <EmptyState
              icon="glyph-Clipboard"
              title={board.length === 0 ? "Nobody is in house" : "Nobody matches those filters"}
              hint={
                board.length === 0
                  ? "Residents appear here once they have been admitted."
                  : "Try a different state or search term."
              }
            />
          }
          actions={
            <Toolbar>
              <SearchInput value={query} onChange={setQuery} placeholder="Name, code or room…" className="min-w-[180px]" />
              <Select aria-label="Filter attendance" value={filter} onChange={setFilter} options={FILTERS} />
              <Can do="attendance.leave.request">
                <Button size="sm" variant="outline" icon="glyph-Briefcase" onClick={() => setRequesting(true)}>
                  Request leave
                </Button>
              </Can>
            </Toolbar>
          }
        />
      </Card>

      {selected.length > 0 && canRecord && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface-2 px-4 py-3">
          <span className="text-body font-semibold text-ink">
            {selected.length} selected
            <button type="button" className="ml-3 text-xs font-medium text-muted hover:text-ink" onClick={() => setSelected([])}>
              Clear
            </button>
          </span>
          <span className="flex gap-2">
            <Button size="sm" variant="okOutline" disabled={pending} onClick={() => reviewBatch("IN")}>
              Mark all in
            </Button>
            <Button size="sm" variant="outline" disabled={pending} onClick={() => reviewBatch("OUT")}>
              Mark all out
            </Button>
          </span>
        </div>
      )}

      {batch && <Modal open title="Review attendance" onClose={() => { if (!pending) setBatch(null); }}>
        <div className="space-y-3">
          <p className="font-semibold">Mark {batch.residentIds.length} residents {batch.type === "IN" ? "in" : "out"}</p>
          <p className="text-sm text-muted">{new Date(batch.occurredAt).toLocaleString(undefined, { timeZoneName: "short" })}</p>
          <ul className="divide-y divide-line">
            {board.filter(r => batch.residentIds.includes(r.id)).map(r => (
              <li key={r.id} className="py-2 text-sm">{r.fullName} · {r.code}</li>
            ))}
          </ul>
          {batchError && <p role="alert" className="text-sm text-bad">{batchError}</p>}
          <Toolbar>
            <Button onClick={confirmBatch} disabled={pending}>{pending ? "Recording…" : "Confirm attendance"}</Button>
            <Button variant="outline" disabled={pending} onClick={() => setBatch(null)}>Cancel</Button>
          </Toolbar>
        </div>
      </Modal>}

      <Card className="mt-4">
        <SectionTitle title="Live feed" subtitle="Every movement, newest first — append-only" />
        {feed.length === 0 ? (
          <EmptyState icon="glyph-Activity" title="No movements recorded yet" />
        ) : (
          <Timeline
            items={feed.slice(0, 20).map((e) => ({
              id: e.id,
              title: `${e.residentName} — ${labelFor(e.type)}`,
              time: fmtDateTime(e.occurredAt),
              text: [e.remarks, e.recordedByName && `by ${e.recordedByName}`, e.corrects && "correction"]
                .filter(Boolean)
                .join(" · "),
              tone: e.type === "IN" ? "ok" : e.type === "OUT" ? "warn" : e.type === "MANUAL_CORRECTION" ? "bad" : "slate",
            }))}
          />
        )}
      </Card>

      <ResidentAttendanceDrawer
        detail={detail}
        onClose={() => setDetail(null)}
        onCorrect={(event) => setCorrecting({ event, residentId: detail.resident.id })}
      />

      <RequestLeaveModal
        open={requesting}
        onClose={() => setRequesting(false)}
        residents={residents}
        onDone={(message) => {
          pushToast({ tone: "ok", message });
          setRequesting(false);
          router.refresh();
        }}
      />

      <RecordReturnModal
        leave={returning}
        onClose={() => setReturning(null)}
        onDone={(message) => {
          pushToast({ tone: "ok", message });
          setReturning(null);
          router.refresh();
        }}
      />

      <CorrectEventModal
        target={correcting}
        onClose={() => setCorrecting(null)}
        onDone={(message) => {
          pushToast({ tone: "ok", message });
          const residentId = correcting.residentId;
          setCorrecting(null);
          openResident(residentId);
          router.refresh();
        }}
      />

      <Toast toast={toast} />
    </>
  );
}

/* -------------------------------------------------------------------------- */

function ResidentAttendanceDrawer({ detail, onClose, onCorrect }) {
  const [calendar, setCalendar] = useState(null);
  const canCorrect = useCan("attendance.event.correct");

  const ready = detail && !detail.loading;

  async function loadCalendar() {
    const now = new Date();
    const result = await monthCalendarAction({
      residentId: detail.resident.id,
      year: now.getFullYear(),
      month: now.getMonth() + 1,
    });
    if (result.ok) setCalendar(result.data);
  }

  return (
    <Drawer
      open={Boolean(detail)}
      onClose={() => {
        setCalendar(null);
        onClose();
      }}
      title={ready ? detail.resident.fullName : "Attendance"}
      subtitle={ready ? detail.resident.code : undefined}
      width="max-w-2xl"
    >
      {detail?.loading && (
        <p className="py-8 text-center text-sm text-muted">
          <Glyph className="glyph-LoaderCircle animate-spin mr-2" />
          Loading history…
        </p>
      )}

      {ready && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={STATE[detail.state.state].tone}>{STATE[detail.state.state].label}</Badge>
            {detail.state.since && <span className="text-xs text-muted">since {fmtDateTime(detail.state.since)}</span>}
          </div>

          <section>
            <SectionTitle title="This month">
              {!calendar && (
                <Button size="sm" variant="ghost" onClick={loadCalendar}>
                  Show calendar
                </Button>
              )}
            </SectionTitle>
            {calendar ? (
              <MonthCalendar days={calendar.days} startPad={calendar.startPad} />
            ) : (
              <p className="text-xs text-muted">Load the month view to see presence day by day.</p>
            )}
          </section>

          <section>
            <SectionTitle title="Movements" subtitle="Corrections supersede a reading without erasing it" />
            {detail.events.length === 0 ? (
              <EmptyState icon="glyph-Activity" title="No movements recorded" />
            ) : (
              <ul className="divide-y divide-line rounded-xl border border-line">
                {detail.events.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                    <span className="min-w-0">
                      <span className="flex items-center gap-2">
                        <span className={`text-body font-medium ${e.isSuperseded ? "text-faint line-through" : "text-ink"}`}>
                          {labelFor(e.type)}
                        </span>
                        {e.isSuperseded && <Badge tone="slate">superseded</Badge>}
                        {e.type === "MANUAL_CORRECTION" && <Badge tone="info">correction</Badge>}
                      </span>
                      <span className="block text-xs text-muted">
                        {fmtDateTime(e.occurredAt)}
                        {e.recordedByName && ` · ${e.recordedByName}`}
                        {e.source !== "MANUAL" && ` · ${e.source.toLowerCase()}`}
                      </span>
                      {e.remarks && <span className="block text-xs italic text-muted">{e.remarks}</span>}
                    </span>
                    {canCorrect && !e.isSuperseded && e.type !== "MANUAL_CORRECTION" && (
                      <Button size="sm" variant="ghost" className="flex-none" onClick={() => onCorrect(e)}>
                        Correct
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {detail.leaves.length > 0 && (
            <section>
              <SectionTitle title="Leave history" />
              <ul className="divide-y divide-line rounded-xl border border-line">
                {detail.leaves.map((l) => (
                  <li key={l.id} className="px-3.5 py-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-body font-semibold text-ink">{l.code}</span>
                      <Badge tone={LEAVE_TONE[l.status]}>{l.status.toLowerCase().replace(/_/g, " ")}</Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-muted">
                      {fmtDate(toIso(l.fromDate))} – {fmtDate(toIso(l.toDate))}
                      {l.actualReturnAt && ` · returned ${fmtDateTime(l.actualReturnAt)}`}
                    </p>
                    <p className="mt-1 text-xs italic text-muted">{l.reason}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </Drawer>
  );
}

function RequestLeaveModal({ open, onClose, residents, onDone }) {
  const [form, setForm] = useState({ residentId: "", fromDate: today(), toDate: today(), reason: "", expectedReturnAt: "" });
  const [fileId, setFileId] = useState("");
  const [fileName, setFileName] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  async function upload(file) {
    setUploading(true);
    const body = new FormData();
    body.set("file", file);
    body.set("kind", "LEAVE_APPLICATION");
    const res = await uploadDocumentAction(body);
    setUploading(false);
    if (res.ok) {
      setFileId(res.data.id);
      setFileName(res.data.name);
    } else setError(res.error);
  }

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await requestLeaveAction({
        residentId: form.residentId,
        fromDate: form.fromDate,
        toDate: form.toDate,
        reason: form.reason,
        expectedReturnAt: form.expectedReturnAt || undefined,
        applicationFileId: fileId || undefined,
      });
      if (result.ok) {
        setForm({ residentId: "", fromDate: today(), toDate: today(), reason: "", expectedReturnAt: "" });
        setFileId("");
        setFileName(null);
        onDone(`Leave ${result.data.code} requested.`);
      } else setError(result.error);
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Request leave"
      subtitle="Goes to a warden for approval"
      width="max-w-xl"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending || !form.residentId || form.reason.trim().length < 5}>
            {pending ? "Submitting…" : "Submit request"}
          </Button>
        </>
      }
    >
      {error && <p role="alert" className="mb-3 rounded-lg bg-bad-soft px-3 py-2.5 text-xs text-bad">{error.message}</p>}

      <Field label="Resident" required>
        <Select
          value={form.residentId}
          onChange={(v) => set({ residentId: v })}
          options={[
            { value: "", label: "Choose a resident…" },
            ...residents.map((r) => ({ value: r.id, label: `${r.fullName} (${r.code})` })),
          ]}
        />
      </Field>

      <FormRow cols={3}>
        <Field label="From" required>
          <DateBox value={form.fromDate} onChange={(v) => set({ fromDate: v })} />
        </Field>
        <Field label="To" required>
          <DateBox value={form.toDate} onChange={(v) => set({ toDate: v })} />
        </Field>
        <Field label="Expected back" hint="Optional, drives the overdue flag">
          <input
            type="datetime-local"
            value={form.expectedReturnAt}
            onChange={(e) => set({ expectedReturnAt: e.target.value })}
            className="h-control w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink outline-none focus:border-brand"
          />
        </Field>
      </FormRow>

      <Field label="Reason" required>
        <Textarea rows={3} value={form.reason} onChange={(e) => set({ reason: e.target.value })} placeholder="e.g. Sister's wedding in Chitwan." />
      </Field>

      <Field label="Written application" hint="Scan or photo, if one was submitted">
        <FileDrop
          label="Attach application"
          fileName={fileName}
          busy={uploading}
          onSelect={upload}
          onClear={() => {
            setFileId("");
            setFileName(null);
          }}
        />
      </Field>
    </Modal>
  );
}

function RecordReturnModal({ leave, onClose, onDone }) {
  const [returnedAt, setReturnedAt] = useState(nowLocal);
  const [remarks, setRemarks] = useState("");
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await recordLeaveReturnAction({
        leaveRequestId: leave.id,
        returnedAt: new Date(returnedAt).toISOString(),
        remarks: remarks || undefined,
      });
      if (result.ok) {
        setRemarks("");
        onDone("Return recorded and resident marked in.");
      } else setError(result.error);
    });
  }

  return (
    <Modal
      open={Boolean(leave)}
      onClose={onClose}
      title="Record a return"
      subtitle={leave ? `${leave.residentName} · ${leave.code}` : undefined}
      width="max-w-md"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending}>
            {pending ? "Recording…" : "Record return"}
          </Button>
        </>
      }
    >
      {error && <p role="alert" className="mb-3 rounded-lg bg-bad-soft px-3 py-2.5 text-xs text-bad">{error.message}</p>}
      <p className="mb-3 flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2.5 text-xs leading-relaxed text-muted">
        <Glyph className="glyph-Info mt-0.5 text-brand" />
        This closes the leave and appends two events: the leave ending, and the resident back in house.
      </p>
      <Field label="Returned at" required>
        <input
          type="datetime-local"
          value={returnedAt}
          onChange={(e) => setReturnedAt(e.target.value)}
          className="h-control w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink outline-none focus:border-brand"
        />
      </Field>
      <Field label="Remarks">
        <Textarea rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
      </Field>
    </Modal>
  );
}

function CorrectEventModal({ target, onClose, onDone }) {
  const [occurredAt, setOccurredAt] = useState(nowLocal);
  const [remarks, setRemarks] = useState("");
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await correctEventAction({
        correctsId: target.event.id,
        residentId: target.residentId,
        occurredAt: new Date(occurredAt).toISOString(),
        remarks,
      });
      if (result.ok) {
        setRemarks("");
        onDone("Correction appended.");
      } else setError(result.error);
    });
  }

  return (
    <Modal
      open={Boolean(target)}
      onClose={onClose}
      title="Correct a reading"
      subtitle={target ? `${labelFor(target.event.type)} at ${fmtDateTime(target.event.occurredAt)}` : undefined}
      width="max-w-md"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending || remarks.trim().length < 5}>
            {pending ? "Appending…" : "Append correction"}
          </Button>
        </>
      }
    >
      {error && <p role="alert" className="mb-3 rounded-lg bg-bad-soft px-3 py-2.5 text-xs text-bad">{error.message}</p>}
      <p className="mb-3 flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2.5 text-xs leading-relaxed text-muted">
        <Glyph className="glyph-ShieldCheck mt-0.5 text-brand" />
        The original reading is not changed or deleted — the database will not allow it. This appends a correction that
        supersedes it, and both stay on the record.
      </p>
      <Field label="Actual time" required>
        <input
          type="datetime-local"
          value={occurredAt}
          onChange={(e) => setOccurredAt(e.target.value)}
          className="h-control w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink outline-none focus:border-brand"
        />
      </Field>
      <Field label="What was wrong?" required>
        <Textarea
          rows={3}
          value={remarks}
          onChange={(e) => setRemarks(e.target.value)}
          placeholder="e.g. Scanned on the way past at 21:40, actually returned at 19:15."
        />
      </Field>
    </Modal>
  );
}

function DateBox({ value, onChange }) {
  return (
    <input
      type="date"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-control w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink outline-none transition focus:border-brand"
    />
  );
}

function labelFor(type) {
  return {
    IN: "Came in",
    OUT: "Went out",
    LEAVE_STARTED: "Left on leave",
    LEAVE_ENDED: "Returned from leave",
    MANUAL_CORRECTION: "Corrected reading",
  }[type] ?? type;
}

function fmtDateTime(value) {
  if (!value) return "—";
  const d = new Date(value);
  return `${fmtDate(d.toISOString().slice(0, 10))}, ${d.toISOString().slice(11, 16)}`;
}

function toIso(value) {
  if (!value) return null;
  return typeof value === "string" ? value.slice(0, 10) : new Date(value).toISOString().slice(0, 10);
}
