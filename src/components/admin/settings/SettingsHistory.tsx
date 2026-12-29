"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, EmptyState, Field, Input } from "../core/Controls";
import { DataTable } from "../core/DataTable";
import { SectionTitle } from "../core/Heading";

type Entry = {
  id: string;
  key: string;
  label: string;
  value: string | null;
  oldValue?: string | null;
  version: string | null;
  when: string;
  actor: string | null;
  approvalReference: string | null;
};

const BASE = "/admin/settings?tab=history";

export default function SettingsHistory({ entries, at, timeZone, error, canExport }: {
  entries: Entry[]; at: string; timeZone: string; error: string | null; canExport: boolean;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState(at);
  const snapshot = Boolean(at) && !error;
  const show = (value: string | null | undefined) => <span className="break-all">{value ?? "—"}</span>;

  return (
    <div className="space-y-4">
      <SectionTitle title="Configuration history" subtitle={`Every recorded change. Times are in ${timeZone}.`}>
        {canExport && !error && (
          <a
            href={`/api/v1/settings/history/export${snapshot ? `?at=${encodeURIComponent(at)}` : ""}`}
            download
            className="inline-flex h-8 items-center rounded-lg border border-line bg-surface px-2.5 text-xs font-semibold text-ink hover:bg-surface-2"
          >
            Export CSV
          </a>
        )}
      </SectionTitle>

      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={event => {
          event.preventDefault();
          router.push(draft ? `${BASE}&at=${encodeURIComponent(draft)}` : BASE);
        }}
      >
        <Field label="Show settings in force at">
          <Input type="datetime-local" value={draft} onChange={event => setDraft(event.target.value)} />
        </Field>
        <Button type="submit" disabled={!draft}>View</Button>
        {at && <Button variant="outline" onClick={() => { setDraft(""); router.push(BASE); }}>All changes</Button>}
      </form>

      {error ? (
        <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2.5 text-xs text-bad">{error}</p>
      ) : (
        <div className="rounded-xl border border-line bg-surface">
          <DataTable<Entry>
            title={snapshot ? "Settings in force" : "Recorded changes"}
            rows={entries}
            searchable
            searchKeys={["label", "key", "actor", "approvalReference"]}
            searchPlaceholder="Setting, person or reference…"
            pageSize={20}
            empty={<EmptyState title="No recorded changes" />}
            columns={[
              { key: "label", label: "Setting", render: row => <div><span className="font-semibold text-ink">{row.label}</span><span className="block text-xs text-muted">{row.key}</span></div> },
              ...(snapshot ? [] : [{ key: "oldValue", label: "Before", render: (row: Entry) => show(row.oldValue) }]),
              { key: "value", label: snapshot ? "Value" : "After", render: row => row.version ? show(row.value) : <span className="text-muted">No record at this time</span> },
              { key: "when", label: "Effective from" },
              { key: "actor", label: "Changed by", render: row => show(row.actor) },
              { key: "approvalReference", label: "Approval", render: row => show(row.approvalReference) },
              { key: "version", label: "Version", render: row => show(row.version) },
            ]}
          />
        </div>
      )}
    </div>
  );
}
