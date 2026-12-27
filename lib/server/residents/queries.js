import "server-only";
import { db } from "@/lib/db";
import { sum, ZERO } from "@/lib/server/money";

/* ==========================================================================
   RESIDENT QUERIES

   A resident's "current room" is not a column: it is resolved through their
   open stay's active bed assignment. Reading it any other way would let the
   list drift from the bed map.
   ========================================================================== */

const OPEN_STAY_STATUSES = ["PENDING", "ACTIVE", "NOTICE_PERIOD"];

const CURRENT_PLACEMENT = {
  where: { status: { in: OPEN_STAY_STATUSES } },
  orderBy: { admissionDate: "desc" },
  take: 1,
  include: {
    bedAssignments: {
      where: { status: "ACTIVE" },
      include: { bed: { include: { room: { select: { id: true, number: true, floor: { select: { level: true } } } } } } },
    },
    invoices: {
      where: { status: { in: ["ISSUED", "PARTIALLY_PAID", "OVERDUE"] } },
      select: { balance: true },
    },
    mealSubscriptions: {
      where: { status: "ACTIVE" },
      include: { mealPlan: { select: { name: true, code: true } } },
    },
  },
};

function shapeResident(resident) {
  const stay = resident.stays?.[0] ?? null;
  const assignment = stay?.bedAssignments?.[0] ?? null;
  const outstanding = stay?.invoices?.length ? sum(stay.invoices.map((i) => String(i.balance))) : ZERO;

  return {
    id: resident.id,
    code: resident.code,
    fullName: resident.fullName,
    type: resident.type,
    status: resident.status,
    gender: resident.gender,
    phone: resident.phone,
    email: resident.email,
    bloodGroup: resident.bloodGroup,
    institutionName: resident.institutionName,
    photoId: resident.photoId,
    createdAt: resident.createdAt,

    stayId: stay?.id ?? null,
    stayCode: stay?.code ?? null,
    stayStatus: stay?.status ?? null,
    admissionDate: stay?.admissionDate ?? null,
    plannedEndDate: stay?.plannedEndDate ?? null,
    monthlyRent: stay ? String(stay.monthlyRent) : null,

    roomId: assignment?.bed.room.id ?? null,
    roomNumber: assignment?.bed.room.number ?? null,
    floorLevel: assignment?.bed.room.floor.level ?? null,
    bedId: assignment?.bed.id ?? null,
    bedLabel: assignment?.bed.label ?? null,

    mealPlanName: stay?.mealSubscriptions?.[0]?.mealPlan.name ?? null,
    outstanding,
  };
}

/** Residents and short-stay guests, with their current placement and balance. */
export async function listResidents({ type, status, includeFormer = false } = {}) {
  const residents = await db.resident.findMany({
    where: {
      ...(type ? { type } : {}),
      ...(status ? { status } : includeFormer ? {} : { status: { not: "CHECKED_OUT" } }),
    },
    orderBy: [{ status: "asc" }, { fullName: "asc" }],
    include: { stays: CURRENT_PLACEMENT },
  });

  return residents.map(shapeResident);
}

/** Everything about one resident, for the detail drawer. */
export async function getResidentDetail(residentId) {
  const resident = await db.resident.findUnique({
    where: { id: residentId },
    include: {
      guardians: { orderBy: { isPrimary: "desc" }, include: { addresses: true } },
      addresses: true,
      documents: {
        orderBy: { createdAt: "desc" },
        include: { file: { select: { id: true, originalName: true, mimeType: true, sizeBytes: true } } },
      },
      stays: {
        orderBy: { admissionDate: "desc" },
        include: {
          hostel: { select: { name: true } },
          bedAssignments: {
            orderBy: { assignedFrom: "desc" },
            include: { bed: { include: { room: { select: { number: true } } } } },
          },
          invoices: {
            orderBy: { issueDate: "desc" },
            select: {
              id: true, number: true, status: true, issueDate: true, dueDate: true,
              grandTotal: true, amountPaid: true, balance: true,
            },
          },
          mealSubscriptions: { include: { mealPlan: { select: { name: true, code: true } } } },
        },
      },
    },
  });

  if (!resident) return null;

  const openStay = resident.stays.find((s) => OPEN_STAY_STATUSES.includes(s.status)) ?? null;
  const allInvoices = resident.stays.flatMap((s) => s.invoices);
  const openInvoices = allInvoices.filter((i) => ["ISSUED", "PARTIALLY_PAID", "OVERDUE"].includes(i.status));

  return {
    ...shapeResident({ ...resident, stays: openStay ? [openStay] : [] }),
    dateOfBirth: resident.dateOfBirth,
    nationality: resident.nationality,
    alternatePhone: resident.alternatePhone,
    emergencyContactName: resident.emergencyContactName,
    emergencyContactPhone: resident.emergencyContactPhone,
    emergencyContactRelation: resident.emergencyContactRelation,
    institutionCourse: resident.institutionCourse,
    institutionYear: resident.institutionYear,
    notes: resident.notes,

    guardians: resident.guardians.map((g) => ({
      id: g.id, fullName: g.fullName, relation: g.relation, phone: g.phone,
      email: g.email, occupation: g.occupation, isPrimary: g.isPrimary,
      identificationType: g.identificationType, identificationNumber: g.identificationNumber,
      address: g.addresses[0] ?? null,
    })),
    addresses: resident.addresses,
    documents: resident.documents.map((d) => ({
      id: d.id, kind: d.kind, identificationType: d.identificationType,
      identificationNumber: d.identificationNumber, verificationStatus: d.verificationStatus,
      expiryDate: d.expiryDate, createdAt: d.createdAt,
      fileName: d.file.originalName, mimeType: d.file.mimeType, sizeBytes: d.file.sizeBytes,
    })),
    stays: resident.stays.map((s) => ({
      id: s.id, code: s.code, status: s.status, hostelName: s.hostel.name,
      admissionDate: s.admissionDate, plannedEndDate: s.plannedEndDate,
      actualCheckoutDate: s.actualCheckoutDate, monthlyRent: String(s.monthlyRent),
      securityDeposit: String(s.securityDeposit),
      checkoutRemarks: s.checkoutRemarks,
      outstandingAtCheckout: s.outstandingAtCheckout ? String(s.outstandingAtCheckout) : null,
      checkedOutWithDues: s.checkedOutWithDues,
      placements: s.bedAssignments.map((a) => ({
        id: a.id, status: a.status, roomNumber: a.bed.room.number, bedLabel: a.bed.label,
        assignedFrom: a.assignedFrom, releasedAt: a.releasedAt, releaseReason: a.releaseReason,
      })),
      mealPlans: s.mealSubscriptions.map((m) => ({
        name: m.mealPlan.name, status: m.status,
        startDate: m.startDate, endDate: m.endDate, monthlyCharge: String(m.monthlyCharge),
      })),
    })),
    invoices: allInvoices.map((i) => ({
      id: i.id, number: i.number, status: i.status, issueDate: i.issueDate, dueDate: i.dueDate,
      grandTotal: String(i.grandTotal), amountPaid: String(i.amountPaid), balance: String(i.balance),
    })),
    outstanding: openInvoices.length ? sum(openInvoices.map((i) => String(i.balance))) : ZERO,
  };
}

/** Headline counts for the residents module. */
export async function getResidentSummary() {
  const [active, notice, guests, checkedOut, pendingKyc] = await Promise.all([
    db.resident.count({ where: { status: "ACTIVE", type: "LONG_STAY" } }),
    db.resident.count({ where: { status: "NOTICE_PERIOD" } }),
    db.resident.count({ where: { status: "ACTIVE", type: "SHORT_STAY_GUEST" } }),
    db.resident.count({ where: { status: "CHECKED_OUT" } }),
    db.residentDocument.count({ where: { verificationStatus: "PENDING" } }),
  ]);

  return { active, notice, guests, checkedOut, pendingKyc };
}

/** Recent admissions and checkouts, for the admissions tab. */
export async function listAdmissions({ limit = 50 } = {}) {
  const stays = await db.stay.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
    include: {
      resident: { select: { id: true, code: true, fullName: true, phone: true, type: true } },
      bedAssignments: {
        orderBy: { assignedFrom: "desc" },
        take: 1,
        include: { bed: { include: { room: { select: { number: true } } } } },
      },
      createdBy: { select: { fullName: true } },
      checkoutBy: { select: { fullName: true } },
    },
  });

  return stays.map((s) => ({
    id: s.id,
    code: s.code,
    status: s.status,
    residentId: s.resident.id,
    residentCode: s.resident.code,
    residentName: s.resident.fullName,
    residentPhone: s.resident.phone,
    residentType: s.resident.type,
    admissionDate: s.admissionDate,
    plannedEndDate: s.plannedEndDate,
    actualCheckoutDate: s.actualCheckoutDate,
    monthlyRent: String(s.monthlyRent),
    roomNumber: s.bedAssignments[0]?.bed.room.number ?? null,
    bedLabel: s.bedAssignments[0]?.bed.label ?? null,
    admittedBy: s.createdBy?.fullName ?? null,
    checkedOutBy: s.checkoutBy?.fullName ?? null,
    checkedOutWithDues: s.checkedOutWithDues,
  }));
}

/** Documents awaiting verification, for the KYC tab. */
export async function listKycDocuments({ status } = {}) {
  const documents = await db.residentDocument.findMany({
    where: { ...(status ? { verificationStatus: status } : {}) },
    orderBy: [{ verificationStatus: "asc" }, { createdAt: "desc" }],
    include: {
      resident: { select: { id: true, code: true, fullName: true, status: true } },
      guardian: { select: { fullName: true, relation: true } },
      file: { select: { originalName: true, mimeType: true, sizeBytes: true } },
      verifiedBy: { select: { fullName: true } },
    },
  });

  return documents.map((d) => ({
    id: d.id,
    kind: d.kind,
    identificationType: d.identificationType,
    identificationNumber: d.identificationNumber,
    verificationStatus: d.verificationStatus,
    issuedDate: d.issuedDate,
    expiryDate: d.expiryDate,
    rejectionReason: d.rejectionReason,
    createdAt: d.createdAt,
    verifiedAt: d.verifiedAt,
    verifiedByName: d.verifiedBy?.fullName ?? null,
    residentId: d.resident?.id ?? null,
    residentCode: d.resident?.code ?? null,
    residentName: d.resident?.fullName ?? d.guardian?.fullName ?? "-",
    isGuardianDocument: Boolean(d.guardian),
    fileName: d.file.originalName,
    mimeType: d.file.mimeType,
    sizeBytes: d.file.sizeBytes,
  }));
}

/** Meal plans available at admission. */
export async function listMealPlans() {
  const plans = await db.mealPlan.findMany({
    where: { isActive: true },
    orderBy: { monthlyCharge: "desc" },
  });

  return plans.map((p) => ({
    id: p.id,
    code: p.code,
    name: p.name,
    description: p.description,
    monthlyCharge: String(p.monthlyCharge),
    includesBreakfast: p.includesBreakfast,
    includesLunch: p.includesLunch,
    includesSnacks: p.includesSnacks,
    includesDinner: p.includesDinner,
  }));
}

/** Open stays, for the checkout picker. */
export async function listOpenStays() {
  const stays = await db.stay.findMany({
    where: { status: { in: OPEN_STAY_STATUSES } },
    orderBy: { admissionDate: "asc" },
    include: {
      resident: { select: { id: true, code: true, fullName: true, phone: true } },
      bedAssignments: {
        where: { status: "ACTIVE" },
        include: { bed: { include: { room: { select: { number: true } } } } },
      },
      invoices: {
        where: { status: { in: ["ISSUED", "PARTIALLY_PAID", "OVERDUE"] } },
        select: { balance: true },
      },
    },
  });

  return stays.map((s) => ({
    id: s.id,
    code: s.code,
    residentId: s.resident.id,
    residentCode: s.resident.code,
    residentName: s.resident.fullName,
    residentPhone: s.resident.phone,
    admissionDate: s.admissionDate,
    plannedEndDate: s.plannedEndDate,
    roomNumber: s.bedAssignments[0]?.bed.room.number ?? null,
    bedLabel: s.bedAssignments[0]?.bed.label ?? null,
    outstanding: s.invoices.length ? sum(s.invoices.map((i) => String(i.balance))) : ZERO,
  }));
}
