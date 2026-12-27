import React from "react";
import { can } from "@/lib/server/auth";
import { Card, EmptyState } from "@/components/admin/ui";
import ModulePage from "@/components/admin/ModulePage";
import { resolveTab } from "@/lib/nav";
import {
  getPropertyMap,
  getOccupancySummary,
  listRooms,
  listRoomTypes,
  getPropertyOptions,
  bedCellState,
} from "@/lib/server/rooms/queries";
import { listOpenStays } from "@/lib/server/residents/queries";
import BedMap from "@/components/admin/rooms/BedMap";
import RoomsTable from "@/components/admin/rooms/RoomsTable";
import RoomTypesPanel from "@/components/admin/rooms/RoomTypesPanel";
import CheckInOutPanel from "@/components/admin/rooms/CheckInOutPanel";

export const metadata = { title: "Rooms & Beds" };

/* One route per module, tabs deep-linked with `?tab=`, exactly as the sidebar
   promises. Each tab loads only what it needs. */
export default async function RoomsPage({ searchParams }) {
  /* Reads are still gated server-side; this just renders an explanation
     rather than throwing a crash page at someone whose role lacks it. */
  if (!(await can("rooms.room.view"))) {
    return <ModulePage href="/admin/rooms" denied />;
  }

  const params = await searchParams;
  const active = resolveTab("/admin/rooms", params?.tab, "bed-map");

  return (
    <ModulePage
      href="/admin/rooms"
      subtitle="Bed is the unit of inventory. Occupancy is derived from live assignments, never stored."
      active={active}
    >
      {active === "bed-map" && <BedMapTab />}
      {active === "rooms" && <RoomsTab />}
      {active === "types" && <RoomTypesTab />}
      {active === "checkin" && <CheckInOutTab />}
      {active === "bookings" && <BookingsTab />}
      {active === "channels" && <ChannelsTab />}
    </ModulePage>
  );
}

async function BedMapTab() {
  const [floors, summary] = await Promise.all([getPropertyMap(), getOccupancySummary()]);

  /* Flattened for the client: the cell state is computed here on the server so
     the map cannot disagree with the dashboard about what is occupied. */
  const shaped = floors.map((floor) => ({
    id: floor.id,
    level: floor.level,
    name: floor.name,
    rooms: floor.rooms.map((room) => ({
      id: room.id,
      number: room.number,
      status: room.status,
      notes: room.notes,
      roomTypeName: room.roomType.name,
      monthlyRent: String(room.monthlyRent ?? room.roomType.baseMonthlyRent),
      occupancyState: room.occupancy.state,
      occupied: room.occupancy.occupied,
      sellable: room.occupancy.sellable,
      beds: room.beds.map((bed) => ({
        id: bed.id,
        label: bed.label,
        status: bed.status,
        cellState: bedCellState(bed),
        occupantName: bed.assignments[0]?.stay.resident.fullName ?? null,
        occupantCode: bed.assignments[0]?.stay.resident.code ?? null,
      })),
    })),
  }));

  return <BedMap floors={shaped} summary={summary} />;
}

async function RoomsTab() {
  const [rooms, options] = await Promise.all([listRooms(), getPropertyOptions()]);
  return <RoomsTable rooms={rooms} options={options} />;
}

async function RoomTypesTab() {
  const [types, options] = await Promise.all([listRoomTypes(), getPropertyOptions()]);
  return <RoomTypesPanel types={types} options={options} />;
}

async function CheckInOutTab() {
  const stays = await listOpenStays();
  return <CheckInOutPanel stays={stays} />;
}

function BookingsTab() {
  return (
    <Card>
      <EmptyState
        icon="fa-calendar-check"
        title="Advance bookings are not enabled yet"
        hint="Reservations for future arrival dates arrive with the short-stay module. Today, arrivals are handled by admitting the resident directly, which allocates the bed immediately."
      />
    </Card>
  );
}

function ChannelsTab() {
  return (
    <Card>
      <EmptyState
        icon="fa-tower-broadcast"
        title="No channel integrations configured"
        hint="Connecting an OTA or booking channel needs credentials and a rate-mapping agreement. Nothing is connected, so nothing is being synced."
      />
    </Card>
  );
}
