"use client";

import { Glyph } from "@/components/admin/Glyph";
import React, { useMemo, useState, useTransition } from "react";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  DetailList,
  Drawer,
  EmptyState,
  GridLegend,
  MiniStat,
  Progress,
  SearchInput,
  Select,
  Toast,
  useToast,
} from "@/components/admin/ui";
import { useCan } from "@/components/admin/ViewerContext";
import { fmtDate, money } from "@/lib/format";
import { bedDetailAction, setBedStatusAction } from "@/server/actions/rooms";

/* ==========================================================================
   BED MAP

   The colour-coded floor plan. Every cell is one real Bed row; its colour is
   `bedCellState()` computed on the server from the bed's status and whether it
   has an ACTIVE assignment. Nothing here decides occupancy for itself.
   ========================================================================== */

const STATE_LABEL = {
  free: "Available",
  full: "Occupied",
  dirty: "Dirty",
  strip: "Stripped",
  maint: "Maintenance",
  off: "Out of service",
};

const BED_STATUS_OPTIONS = [
  { value: "AVAILABLE", label: "Available - ready to let" },
  { value: "DIRTY", label: "Dirty - needs cleaning" },
  { value: "BED_STRIPPED", label: "Stripped - linen removed" },
  { value: "MAINTENANCE_REQUIRED", label: "Maintenance required" },
  { value: "OUT_OF_SERVICE", label: "Out of service" },
];

export default function BedMap({ floors, summary }) {
  const [query, setQuery] = useState("");
  const [floorFilter, setFloorFilter] = useState("all");
  const [stateFilter, setStateFilter] = useState("all");

  const [selectedBedId, setSelectedBedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [pending, startTransition] = useTransition();
  const [toast, pushToast] = useToast();

  const canEditBed = useCan("rooms.room.update");

  const legend = useMemo(() => {
    const counts = { free: 0, full: 0, dirty: 0, strip: 0, maint: 0, off: 0 };
    for (const floor of floors) {
      for (const room of floor.rooms) {
        for (const bed of room.beds) counts[bed.cellState] = (counts[bed.cellState] ?? 0) + 1;
      }
    }
    return Object.entries(STATE_LABEL).map(([state, label]) => ({ state, label, count: counts[state] ?? 0 }));
  }, [floors]);

  const visibleFloors = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return floors
      .filter((floor) => floorFilter === "all" || String(floor.level) === floorFilter)
      .map((floor) => ({
        ...floor,
        rooms: floor.rooms
          .map((room) => ({
            ...room,
            beds: room.beds.filter((bed) => stateFilter === "all" || bed.cellState === stateFilter),
          }))
          .filter((room) => {
            if (room.beds.length === 0) return false;
            if (!needle) return true;
            return (
              room.number.toLowerCase().includes(needle) ||
              room.roomTypeName.toLowerCase().includes(needle) ||
              room.beds.some((b) => (b.occupantName ?? "").toLowerCase().includes(needle))
            );
          }),
      }))
      .filter((floor) => floor.rooms.length > 0);
  }, [floors, query, floorFilter, stateFilter]);

  async function openBed(bedId) {
    setSelectedBedId(bedId);
    setLoadingDetail(true);
    setDetail(null);
    const result = await bedDetailAction(bedId);
    setLoadingDetail(false);
    if (result.ok) setDetail(result.data);
    else pushToast({ tone: "bad", message: result.error.message });
  }

  function closeDrawer() {
    setSelectedBedId(null);
    setDetail(null);
  }

  function changeStatus(status) {
    const label = BED_STATUS_OPTIONS.find((o) => o.value === status)?.label ?? status;
    setConfirm({
      status,
      title: "Change bed status",
      message: `Mark bed ${detail.label} in room ${detail.roomNumber} as "${label}"? The bed map and housekeeping will both update.`,
    });
  }

  function applyStatus() {
    const { status } = confirm;
    setConfirm(null);
    startTransition(async () => {
      const result = await setBedStatusAction({ bedId: detail.id, status });
      if (result.ok) {
        pushToast({ tone: "ok", message: `Bed ${detail.label} updated.` });
        await openBed(detail.id);
      } else {
        pushToast({ tone: "bad", message: result.error.message });
      }
    });
  }

  const occupancyPct = summary.sellableBeds > 0 ? (summary.occupiedBeds / summary.sellableBeds) * 100 : 0;

  return (
    <div className="space-y-4">
      {/* ---- summary ---- */}
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="grid w-full grid-cols-2 gap-3 sm:grid-cols-4 xl:flex-1">
            <MiniStat label="Occupied" value={summary.occupiedBeds} tone="slate" icon="glyph-BedDouble" />
            <MiniStat label="Vacant" value={summary.vacantBeds} tone="ok" icon="glyph-DoorOpen" />
            <MiniStat label="Needs cleaning" value={summary.dirtyBeds} tone="info" icon="glyph-BrushCleaning" />
            <MiniStat label="Out of service" value={summary.offlineBeds} tone="slate" icon="glyph-Wrench" />
          </div>
          <div className="w-full max-w-xs">
            <Progress
              value={occupancyPct}
              tone={occupancyPct > 90 ? "bad" : occupancyPct > 70 ? "warn" : "ok"}
              label="Occupancy"
              right={`${summary.occupiedBeds}/${summary.sellableBeds} sellable`}
            />
          </div>
        </div>
      </Card>

      {/* ---- filters ---- */}
      <Card>
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Room, type or resident name…"
            className="min-w-[200px] flex-1"
          />
          <Select aria-label="Filter by floor" className="sm:max-w-44"
            value={floorFilter}
            onChange={setFloorFilter}
            options={[
              { value: "all", label: "All floors" },
              ...floors.map((f) => ({ value: String(f.level), label: f.name })),
            ]}
          />
          <Select aria-label="Filter by bed state" className="sm:max-w-44"
            value={stateFilter}
            onChange={setStateFilter}
            options={[
              { value: "all", label: "All states" },
              ...Object.entries(STATE_LABEL).map(([value, label]) => ({ value, label })),
            ]}
          />
        </div>
        <div className="mt-3 border-t border-line pt-3">
          <GridLegend items={legend} />
        </div>
      </Card>

      {/* ---- the map ---- */}
      {visibleFloors.length === 0 ? (
        <Card>
          <EmptyState
            icon="glyph-Search"
            title="No beds match those filters"
            hint="Try a different floor, state or search term."
          >
            <Button
              variant="outline"
              onClick={() => {
                setQuery("");
                setFloorFilter("all");
                setStateFilter("all");
              }}
            >
              Clear filters
            </Button>
          </EmptyState>
        </Card>
      ) : (
        visibleFloors.map((floor) => (
          <Card key={floor.id}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-section font-semibold text-ink">{floor.name}</h3>
                <p className="mt-0.5 text-xs text-muted">
                  Floor {floor.level} · {floor.rooms.length} room{floor.rooms.length === 1 ? "" : "s"}
                </p>
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
              {floor.rooms.map((room) => (
                <div key={room.id} className="rounded-xl border border-line p-3">
                  <div className="mb-2.5 flex flex-wrap items-center gap-2">
                    <span className="text-body font-bold text-ink">Room {room.number}</span>
                    <Badge tone="slate">{room.roomTypeName}</Badge>
                    <RoomStateBadge state={room.occupancyState} />
                    <span className="tnum text-xs text-muted">
                      {room.occupied}/{room.sellable} beds · {money(room.monthlyRent)}/mo
                    </span>
                    {room.notes && (
                      <span className="text-xs italic text-muted" title={room.notes}>
                        <Glyph className="glyph-Info mr-1" />
                        {room.notes.length > 44 ? `${room.notes.slice(0, 44)}…` : room.notes}
                      </span>
                    )}
                  </div>

                  <div className="adm-grid">
                    {room.beds.map((bed) => (
                      <button
                        key={bed.id}
                        type="button"
                        onClick={() => openBed(bed.id)}
                        className="adm-cell"
                        data-state={bed.cellState}
                        data-selected={bed.id === selectedBedId ? "true" : undefined}
                        title={
                          bed.occupantName
                            ? `${bed.occupantName} — ${STATE_LABEL[bed.cellState]}`
                            : `Bed ${bed.label} — ${STATE_LABEL[bed.cellState]}`
                        }
                      >
                        {bed.label}
                        <small>{bed.occupantName ? bed.occupantName.split(" ")[0] : STATE_LABEL[bed.cellState]}</small>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        ))
      )}

      {/* ---- detail drawer ---- */}
      <Drawer
        open={Boolean(selectedBedId)}
        onClose={closeDrawer}
        title={detail ? `Room ${detail.roomNumber} · Bed ${detail.label}` : "Bed"}
        subtitle={detail ? `${detail.roomTypeName} · ${detail.floorName}` : undefined}
        width="max-w-lg"
      >
        {loadingDetail && (
          <p className="py-8 text-center text-sm text-muted">
            <Glyph className="glyph-LoaderCircle animate-spin mr-2" />
            Loading bed…
          </p>
        )}

        {detail && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={detail.occupant ? "bad" : "ok"}>{detail.occupant ? "Occupied" : "Vacant"}</Badge>
              <Badge tone="slate">{detail.status.toLowerCase().replace(/_/g, " ")}</Badge>
              <span className="tnum text-xs text-muted">{money(detail.monthlyRent)}/month</span>
            </div>

            {detail.occupant ? (
              <div className="rounded-xl border border-line bg-surface-2 p-3.5">
                <p className="text-body font-bold text-ink">{detail.occupant.residentName}</p>
                <p className="mt-0.5 text-xs text-muted">
                  {detail.occupant.residentCode} · {detail.occupant.residentPhone}
                </p>
                <DetailList
                  cols={2}
                  items={[
                    { label: "Since", value: fmtDate(toIso(detail.occupant.assignedFrom)) },
                    { label: "Rent", value: money(detail.occupant.monthlyRent) },
                    { label: "Stay", value: detail.occupant.stayCode },
                  ]}
                />
              </div>
            ) : (
              <EmptyState icon="glyph-BedDouble" title="Nobody is in this bed" hint="It can be allocated from the admission wizard." />
            )}

            {canEditBed && (
              <div>
                <p className="mb-1.5 text-xs font-semibold text-ink-2">Housekeeping status</p>
                {detail.occupant ? (
                  <p className="rounded-lg bg-surface-2 px-3 py-2.5 text-xs leading-relaxed text-muted">
                    <Glyph className="glyph-Lock mr-1.5 text-faint" />
                    This bed is occupied. Check the resident out or transfer them before changing its status.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {BED_STATUS_OPTIONS.filter((o) => o.value !== detail.status).map((option) => (
                      <Button
                        key={option.value}
                        size="sm"
                        variant="outline"
                        disabled={pending}
                        onClick={() => changeStatus(option.value)}
                      >
                        {option.label.split(" - ")[0]}
                      </Button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {detail.history.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-semibold text-ink-2">Previous occupants</p>
                <ul className="space-y-2">
                  {detail.history.map((h) => (
                    <li key={h.id} className="rounded-lg border border-line px-3 py-2">
                      <p className="text-body font-semibold text-ink">{h.residentName}</p>
                      <p className="mt-0.5 text-xs text-muted">
                        {fmtDate(toIso(h.assignedFrom))} – {h.releasedAt ? fmtDate(toIso(h.releasedAt)) : "present"}
                      </p>
                      {h.releaseReason && <p className="mt-1 text-xs italic text-muted">{h.releaseReason}</p>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </Drawer>

      <ConfirmDialog pending={pending}
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        onConfirm={applyStatus}
        title={confirm?.title}
        message={confirm?.message}
        confirmLabel="Yes, update the bed"
        tone="primary"
      />

      <Toast toast={toast} />
    </div>
  );
}

function RoomStateBadge({ state }) {
  const map = {
    EMPTY: { tone: "ok", label: "Empty" },
    PARTIAL: { tone: "warn", label: "Partly filled" },
    FULL: { tone: "bad", label: "Full" },
    OFFLINE: { tone: "slate", label: "Offline" },
  };
  const item = map[state] ?? map.EMPTY;
  return <Badge tone={item.tone}>{item.label}</Badge>;
}

/** Dates cross the server boundary as Date objects or ISO strings. */
function toIso(value) {
  if (!value) return null;
  return typeof value === "string" ? value.slice(0, 10) : new Date(value).toISOString().slice(0, 10);
}
