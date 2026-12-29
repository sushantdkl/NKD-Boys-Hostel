"use client";

import { Glyph } from "@/components/admin/Glyph";
import React, { useState, useTransition } from "react";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  EmptyState,
  Field,
  FormRow,
  Input,
  Modal,
  Progress,
  Select,
  Textarea,
  Toast,
  Toolbar,
  useToast,
} from "@/components/admin/ui";
import { Can, useCan } from "@/components/admin/ViewerContext";
import { money } from "@/lib/format";
import { archiveRoomAction, createRoomAction, updateRoomAction } from "@/server/actions/rooms";

const ROOM_STATUS = [
  { value: "ACTIVE", label: "Active" },
  { value: "MAINTENANCE", label: "Maintenance" },
  { value: "OUT_OF_SERVICE", label: "Out of service" },
];

const GENDER = [
  { value: "MALE", label: "Male" },
  { value: "FEMALE", label: "Female" },
  { value: "MIXED", label: "Mixed" },
];

const OCCUPANCY_TONE = { EMPTY: "ok", PARTIAL: "warn", FULL: "bad", OFFLINE: "slate" };
const OCCUPANCY_LABEL = { EMPTY: "Empty", PARTIAL: "Partly filled", FULL: "Full", OFFLINE: "Offline" };

export default function RoomsTable({ rooms, options }) {
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(null);
  const [archiving, setArchiving] = useState(null);
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();
  const [toast, pushToast] = useToast();

  const canCreate = useCan("rooms.room.create");
  const canUpdate = useCan("rooms.room.update");

  function submitCreate(formData) {
    setError(null);
    startTransition(async () => {
      const result = await createRoomAction(Object.fromEntries(formData));
      if (result.ok) {
        setCreating(false);
        pushToast({ tone: "ok", message: `Room ${result.data.number} created.` });
      } else {
        setError(result.error);
      }
    });
  }

  function submitEdit(formData) {
    setError(null);
    startTransition(async () => {
      const result = await updateRoomAction({ roomId: editing.id, ...Object.fromEntries(formData) });
      if (result.ok) {
        setEditing(null);
        pushToast({ tone: "ok", message: "Room updated." });
      } else {
        setError(result.error);
      }
    });
  }

  function confirmArchive() {
    const room = archiving;
    setArchiving(null);
    startTransition(async () => {
      const result = await archiveRoomAction({ roomId: room.id });
      if (result.ok) pushToast({ tone: "ok", message: `Room ${room.number} archived.` });
      else pushToast({ tone: "bad", message: result.error.message });
    });
  }

  const columns = [
    {
      key: "number",
      label: "Room",
      render: (row) => (
        <div>
          <span className="font-semibold text-ink">{row.number}</span>
          <span className="ml-2 text-xs text-muted">{row.floorName}</span>
        </div>
      ),
    },
    { key: "roomTypeName", label: "Type" },
    {
      key: "occupied",
      label: "Occupancy",
      sortValue: (row) => (row.sellable ? row.occupied / row.sellable : -1),
      render: (row) => (
        <div className="min-w-[120px]">
          <Progress
            value={row.sellable ? (row.occupied / row.sellable) * 100 : 0}
            tone={OCCUPANCY_TONE[row.occupancyState]}
            size="sm"
            right={`${row.occupied}/${row.sellable}`}
          />
        </div>
      ),
    },
    {
      key: "occupancyState",
      label: "State",
      render: (row) => <Badge tone={OCCUPANCY_TONE[row.occupancyState]}>{OCCUPANCY_LABEL[row.occupancyState]}</Badge>,
    },
    {
      key: "monthlyRent",
      label: "Rent",
      sortValue: (row) => Number(row.monthlyRent),
      render: (row) => <span className="tnum">{money(row.monthlyRent)}</span>,
    },
    {
      key: "genderAllowance",
      label: "Allows",
      render: (row) => <span className="text-xs text-muted">{row.genderAllowance.toLowerCase()}</span>,
    },
    {
      key: "actions",
      label: "",
      render: (row) => (
        <div className="flex justify-end gap-1.5">
          <Can do="rooms.room.update">
            <Button size="sm" variant="ghost" icon="glyph-Pen" onClick={() => setEditing(row)}>
              Edit
            </Button>
          </Can>
          <Can do="rooms.room.archive">
            <Button
              size="sm"
              variant="ghost"
              icon="glyph-Archive"
              onClick={() => setArchiving(row)}
              disabled={row.occupied > 0}
              title={row.occupied > 0 ? "Occupied rooms cannot be archived" : "Archive this room"}
            >
              Archive
            </Button>
          </Can>
        </div>
      ),
    },
  ];

  return (
    <>
      <Card padded={false}>
        <DataTable
          title="Rooms"
          rows={rooms}
          columns={columns}
          searchable
          searchKeys={["number", "roomTypeName", "floorName"]}
          searchPlaceholder="Room number, type or floor…"
          exportable
          showPageSize
          pageSize={15}
          initialSort={{ key: "number", dir: "asc" }}
          empty={
            <EmptyState
              icon="glyph-DoorClosed"
              title="No rooms yet"
              hint={
                canCreate
                  ? "Add the first room to start building the property."
                  : "Ask a warden or super admin to add rooms."
              }
            />
          }
          actions={
            <Toolbar>
              <Can do="rooms.room.create">
                <Button size="sm" icon="glyph-Plus" onClick={() => setCreating(true)}>
                  Add room
                </Button>
              </Can>
            </Toolbar>
          }
        />
      </Card>

      {/* ---- create ---- */}
      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title="Add a room"
        subtitle="Beds are created automatically, labelled A, B, C…"
        width="max-w-xl"
      >
        <form action={submitCreate} id="create-room">
          <FormErrors error={error} />
          <FormRow cols={2}>
            <Field label="Room number" required>
              <Input name="number" required placeholder="e.g. 405" />
            </Field>
            <Field label="Floor" required>
              <Select
                name="floorId"
                required
                options={options.floors.map((f) => ({ value: f.id, label: f.name }))}
              />
            </Field>
          </FormRow>
          <FormRow cols={2}>
            <Field label="Room type" required>
              <Select
                name="roomTypeId"
                required
                options={options.roomTypes.map((t) => ({
                  value: t.id,
                  label: `${t.name} - ${money(t.baseMonthlyRent)}`,
                }))}
              />
            </Field>
            <Field label="Beds" required hint="How many beds this room holds">
              <Input name="capacity" type="number" min="1" max="20" defaultValue="3" required />
            </Field>
          </FormRow>
          <FormRow cols={2}>
            <Field label="Allows">
              <Select name="genderAllowance" defaultValue="MALE" options={GENDER} />
            </Field>
            <Field label="Rent override" hint="Leave blank to use the room type's rate">
              <Input name="monthlyRent" placeholder="e.g. 12500.00" />
            </Field>
          </FormRow>
          <Field label="Notes">
            <Textarea name="notes" rows={2} placeholder="Anything worth recording about this room" />
          </Field>
          <input type="hidden" name="hostelId" value={options.hostels[0]?.id ?? ""} />
          <input type="hidden" name="createBeds" value="true" />
        </form>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setCreating(false)}>
            Cancel
          </Button>
          <Button type="submit" form="create-room" disabled={pending}>
            {pending ? "Creating…" : "Create room"}
          </Button>
        </div>
      </Modal>

      {/* ---- edit ---- */}
      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing ? `Room ${editing.number}` : "Room"}
        subtitle={editing ? `${editing.roomTypeName} · ${editing.floorName}` : undefined}
        width="max-w-lg"
      >
        {editing && (
          <>
            <form action={submitEdit} id="edit-room">
              <FormErrors error={error} />
              {editing.occupied > 0 && (
                <p className="mb-3 flex items-start gap-2 rounded-lg bg-warn-soft px-3 py-2.5 text-xs leading-relaxed text-warn">
                  <Glyph className="glyph-Info mt-0.5" />
                  {editing.occupied} bed{editing.occupied === 1 ? " is" : "s are"} occupied. The room cannot be taken out
                  of service until those residents are moved or checked out.
                </p>
              )}
              <FormRow cols={2}>
                <Field label="Status">
                  <Select name="status" defaultValue={editing.status} options={ROOM_STATUS} />
                </Field>
                <Field label="Allows">
                  <Select name="genderAllowance" defaultValue={editing.genderAllowance} options={GENDER} />
                </Field>
              </FormRow>
              <Field label="Rent override" hint="Existing stays keep the rent they were admitted on">
                <Input name="monthlyRent" defaultValue={editing.monthlyRent} />
              </Field>
              <Field label="Notes">
                <Textarea name="notes" rows={2} defaultValue={editing.notes ?? ""} />
              </Field>
            </form>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button type="submit" form="edit-room" disabled={pending || !canUpdate}>
                {pending ? "Saving…" : "Save changes"}
              </Button>
            </div>
          </>
        )}
      </Modal>

      <ConfirmDialog pending={pending}
        open={Boolean(archiving)}
        onClose={() => setArchiving(null)}
        onConfirm={confirmArchive}
        title="Archive this room?"
        message={
          archiving
            ? `Room ${archiving.number} and its ${archiving.totalBeds} bed(s) will be hidden from the bed map and cannot be allocated. Nothing is deleted — every past stay, invoice and assignment is kept.`
            : ""
        }
        confirmLabel="Yes, archive it"
      />

      <Toast toast={toast} />
    </>
  );
}

/** Renders whichever of the standard error shapes came back from the action. */
export function FormErrors({ error }) {
  if (!error) return null;
  return (
    <div role="alert" className="mb-3 rounded-lg bg-bad-soft px-3 py-2.5 text-xs leading-relaxed text-bad">
      <p className="flex items-start gap-2 font-semibold">
        <Glyph className="glyph-CircleAlert mt-0.5" />
        {error.message}
      </p>
      {error.fields && (
        <ul className="mt-1.5 ml-5 list-disc space-y-0.5">
          {Object.entries(error.fields).map(([field, messages]) => (
            <li key={field}>
              <span className="font-medium">{field}</span>: {messages.join(" ")}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
