"use client";

import { Glyph } from "@/components/admin/Glyph";
import React, { useState, useTransition } from "react";
import {
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  Field,
  FormRow,
  Input,
  KpiRow,
  Modal,
  Progress,
  SectionTitle,
  Textarea,
  Toast,
  useToast,
} from "@/components/admin/ui";
import { Can } from "@/components/admin/ViewerContext";
import { money, pct } from "@/lib/format";
import { createRoomTypeAction, updateRoomTypeAction } from "@/server/actions/rooms";
import { FormErrors } from "@/components/admin/rooms/RoomsTable";

/* Rate plans. Editing a rate never rewrites an existing stay or an issued
   invoice: both hold their own snapshot of what was agreed. */
export default function RoomTypesPanel({ types, options }) {
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();
  const [toast, pushToast] = useToast();

  function submitCreate(formData) {
    setError(null);
    startTransition(async () => {
      const result = await createRoomTypeAction({
        ...Object.fromEntries(formData),
        hostelId: options.hostels[0]?.id,
        amenities: String(formData.get("amenities") || "")
          .split(",")
          .map((a) => a.trim())
          .filter(Boolean),
      });
      if (result.ok) {
        setCreating(false);
        pushToast({ tone: "ok", message: `Room type ${result.data.code} created.` });
      } else {
        setError(result.error);
      }
    });
  }

  function submitEdit(formData) {
    setError(null);
    startTransition(async () => {
      const result = await updateRoomTypeAction({ roomTypeId: editing.id, ...Object.fromEntries(formData) });
      if (result.ok) {
        setEditing(null);
        pushToast({ tone: "ok", message: "Room type updated." });
      } else {
        setError(result.error);
      }
    });
  }

  if (types.length === 0) {
    return (
      <Card>
        <EmptyState icon="glyph-Layers" title="No room types yet" hint="A room type carries the rate and deposit that rooms inherit.">
          <Can do="rooms.type.manage">
            <Button icon="glyph-Plus" onClick={() => setCreating(true)}>
              Add room type
            </Button>
          </Can>
        </EmptyState>
      </Card>
    );
  }

  return (
    <>
      <Card>
        <SectionTitle title="Room types" subtitle="Rate plans, capacity and live utilisation">
          <Can do="rooms.type.manage">
            <Button size="sm" icon="glyph-Plus" onClick={() => setCreating(true)}>
              Add type
            </Button>
          </Can>
        </SectionTitle>

        <KpiRow cols={3}>
          {types.map((type) => (
            <div key={type.id} className="rounded-xl border border-line bg-surface p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-[0.875rem] font-bold text-ink">{type.name}</p>
                  <p className="mt-0.5 text-xs text-muted">
                    {type.code} · {type.defaultCapacity} bed{type.defaultCapacity === 1 ? "" : "s"}
                  </p>
                </div>
                {!type.isActive && <Badge tone="slate">Inactive</Badge>}
              </div>

              <p className="tnum mt-3 text-xl font-bold text-ink">{money(type.baseMonthlyRent)}</p>
              <p className="text-xs text-muted">per bed, per month</p>

              <div className="mt-3 border-t border-line pt-3">
                <Progress
                  value={type.utilisation}
                  tone={type.utilisation > 90 ? "bad" : type.utilisation > 60 ? "warn" : "ok"}
                  size="sm"
                  label="Utilisation"
                  right={`${type.occupied}/${type.sellable}`}
                />
                <p className="mt-2 text-xs text-muted">
                  {type.roomCount} room{type.roomCount === 1 ? "" : "s"} · deposit {money(type.securityDeposit)}
                </p>
              </div>

              {type.amenities?.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1">
                  {type.amenities.slice(0, 3).map((a) => (
                    <Chip key={a}>{a}</Chip>
                  ))}
                  {type.amenities.length > 3 && <Chip>+{type.amenities.length - 3}</Chip>}
                </div>
              )}

              <Can do="rooms.type.manage">
                <Button size="sm" variant="outline" icon="glyph-Pen" className="mt-3 w-full" onClick={() => setEditing(type)}>
                  Edit rate
                </Button>
              </Can>
            </div>
          ))}
        </KpiRow>
      </Card>

      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title="Add a room type"
        subtitle="Rooms inherit this rate unless they override it"
        width="max-w-xl"
      >
        <form action={submitCreate} id="create-type">
          <FormErrors error={error} />
          <FormRow cols={2}>
            <Field label="Name" required>
              <Input name="name" required placeholder="e.g. 5-Bed Sharing" />
            </Field>
            <Field label="Code" required hint="Short, unique, upper case">
              <Input name="code" required placeholder="e.g. FIVE" />
            </Field>
          </FormRow>
          <FormRow cols={3}>
            <Field label="Beds per room" required>
              <Input name="defaultCapacity" type="number" min="1" max="20" defaultValue="3" required />
            </Field>
            <Field label="Monthly rent" required hint="NPR per bed">
              <Input name="baseMonthlyRent" required placeholder="12000.00" />
            </Field>
            <Field label="Security deposit">
              <Input name="securityDeposit" defaultValue="0.00" />
            </Field>
          </FormRow>
          <Field label="Nightly rate" hint="Only for types open to short stays">
            <Input name="baseNightlyRate" placeholder="850.00" />
          </Field>
          <Field label="Amenities" hint="Comma separated">
            <Input name="amenities" placeholder="Study desk, Wardrobe, Attached washroom" />
          </Field>
          <Field label="Description">
            <Textarea name="description" rows={2} />
          </Field>
        </form>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setCreating(false)}>
            Cancel
          </Button>
          <Button type="submit" form="create-type" disabled={pending}>
            {pending ? "Creating…" : "Create type"}
          </Button>
        </div>
      </Modal>

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing ? editing.name : "Room type"}
        subtitle={editing ? `${editing.roomCount} rooms currently on this rate` : undefined}
        width="max-w-lg"
      >
        {editing && (
          <>
            <form action={submitEdit} id="edit-type">
              <FormErrors error={error} />
              <p className="mb-3 flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2.5 text-xs leading-relaxed text-muted">
                <Glyph className="glyph-Info mt-0.5 text-brand" />
                Changing the rate affects future admissions only. Residents already admitted keep the rent recorded on
                their stay, and issued invoices are never rewritten.
              </p>
              <Field label="Name">
                <Input name="name" defaultValue={editing.name} />
              </Field>
              <FormRow cols={2}>
                <Field label="Monthly rent">
                  <Input name="baseMonthlyRent" defaultValue={editing.baseMonthlyRent} />
                </Field>
                <Field label="Security deposit">
                  <Input name="securityDeposit" defaultValue={editing.securityDeposit} />
                </Field>
              </FormRow>
              <Field label="Nightly rate">
                <Input name="baseNightlyRate" defaultValue={editing.baseNightlyRate ?? ""} />
              </Field>
              <Field label="Description">
                <Textarea name="description" rows={2} defaultValue={editing.description ?? ""} />
              </Field>
              <label className="mt-3 flex items-center gap-2 text-xs font-medium text-ink-2">
                <input type="checkbox" name="isActive" value="true" defaultChecked={editing.isActive} />
                Available for new admissions
              </label>
            </form>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button type="submit" form="edit-type" disabled={pending}>
                {pending ? "Saving…" : "Save changes"}
              </Button>
            </div>
          </>
        )}
      </Modal>

      <Toast toast={toast} />
    </>
  );
}
