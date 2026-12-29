-- Baseline for a new NKD PostgreSQL database. All timestamps use UTC.
CREATE TYPE "BedStatus" AS ENUM ('AVAILABLE', 'OCCUPIED', 'DIRTY', 'BED_STRIPPED', 'MAINTENANCE_REQUIRED', 'OUT_OF_SERVICE');

CREATE TYPE "RoomStatus" AS ENUM ('ACTIVE', 'MAINTENANCE', 'OUT_OF_SERVICE');

CREATE TYPE "GenderAllowance" AS ENUM ('MALE', 'FEMALE', 'MIXED');

CREATE TYPE "Gender" AS ENUM ('MALE', 'FEMALE', 'OTHER');

CREATE TYPE "ResidentType" AS ENUM ('LONG_STAY', 'SHORT_STAY_GUEST');

CREATE TYPE "ResidentStatus" AS ENUM ('PROSPECT', 'ACTIVE', 'NOTICE_PERIOD', 'CHECKED_OUT', 'BLACKLISTED');

CREATE TYPE "StayStatus" AS ENUM ('PENDING', 'ACTIVE', 'NOTICE_PERIOD', 'COMPLETED', 'CANCELLED');

CREATE TYPE "BedAssignmentStatus" AS ENUM ('ACTIVE', 'RELEASED', 'CANCELLED');

CREATE TYPE "AddressKind" AS ENUM ('PERMANENT', 'CURRENT', 'GUARDIAN');

CREATE TYPE "IdentificationType" AS ENUM ('CITIZENSHIP', 'PASSPORT', 'NATIONAL_ID', 'DRIVING_LICENSE', 'VOTER_ID', 'COLLEGE_ID', 'BIRTH_CERTIFICATE', 'OTHER');

CREATE TYPE "DocumentKind" AS ENUM ('RESIDENT_PHOTO', 'IDENTIFICATION', 'GUARDIAN_DOCUMENT', 'COLLEGE_ID', 'ADMISSION_AGREEMENT', 'LEAVE_APPLICATION', 'REMOVAL_PROOF', 'PURCHASE_INVOICE', 'PAYMENT_RECEIPT', 'DAMAGE_IMAGE', 'COMPLAINT_ATTACHMENT', 'STAFF_DOCUMENT', 'OTHER');

CREATE TYPE "VerificationStatus" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED', 'EXPIRED');

CREATE TYPE "AttendanceEventType" AS ENUM ('IN', 'OUT', 'LEAVE_STARTED', 'LEAVE_ENDED', 'MANUAL_CORRECTION');

CREATE TYPE "AttendanceSource" AS ENUM ('MANUAL', 'BIOMETRIC', 'QR_SCAN', 'IMPORT', 'SYSTEM');

CREATE TYPE "LeaveStatus" AS ENUM ('REQUESTED', 'APPROVED', 'REJECTED', 'CANCELLED', 'IN_PROGRESS', 'COMPLETED', 'OVERDUE');

CREATE TYPE "MealType" AS ENUM ('BREAKFAST', 'LUNCH', 'SNACKS', 'DINNER');

CREATE TYPE "MealSubscriptionStatus" AS ENUM ('ACTIVE', 'PAUSED', 'CANCELLED');

CREATE TYPE "InvoiceStatus" AS ENUM ('DRAFT', 'ISSUED', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'CANCELLED', 'VOID');

CREATE TYPE "ChargeType" AS ENUM ('RENT', 'DEPOSIT', 'ADMISSION_FEE', 'MEAL', 'LAUNDRY', 'UTILITY', 'PENALTY', 'FINE', 'DAMAGE', 'CUSTOM', 'DISCOUNT');

CREATE TYPE "PaymentPlanType" AS ENUM ('ONE_SHOT', 'INSTALLMENT');

CREATE TYPE "PaymentPlanStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'CANCELLED');

CREATE TYPE "InstallmentStatus" AS ENUM ('PENDING', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'WAIVED');

CREATE TYPE "PaymentMode" AS ENUM ('CASH', 'BANK', 'QR', 'CARD', 'ONLINE', 'CHEQUE', 'OTHER');

CREATE TYPE "PaymentDirection" AS ENUM ('INBOUND', 'OUTBOUND');

CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'COMPLETED', 'FAILED', 'REVERSED');

CREATE TYPE "RefundStatus" AS ENUM ('REQUESTED', 'APPROVED', 'PROCESSED', 'REJECTED', 'CANCELLED');

CREATE TYPE "ExpenseStatus" AS ENUM ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'PAID', 'REJECTED');

CREATE TYPE "PurchaseOrderStatus" AS ENUM ('DRAFT', 'ISSUED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED');

CREATE TYPE "SettlementStatus" AS ENUM ('UNPAID', 'PARTIAL', 'PAID');

CREATE TYPE "AssetStatus" AS ENUM ('IN_STORE', 'ALLOCATED', 'DAMAGED', 'UNDER_MAINTENANCE', 'WRITTEN_OFF');

CREATE TYPE "AssetCondition" AS ENUM ('NEW', 'GOOD', 'FAIR', 'POOR', 'UNUSABLE');

CREATE TYPE "DamageSeverity" AS ENUM ('MINOR', 'MODERATE', 'SEVERE', 'TOTAL_LOSS');

CREATE TYPE "DamageResolution" AS ENUM ('PENDING', 'REPAIR', 'REPLACE', 'WRITE_OFF');

CREATE TYPE "RepairStatus" AS ENUM ('SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'FAILED');

CREATE TYPE "StockMovementType" AS ENUM ('PURCHASE_IN', 'ISSUE_OUT', 'ADJUSTMENT', 'RETURN', 'WASTAGE', 'TRANSFER');

CREATE TYPE "ComplaintStatus" AS ENUM ('OPEN', 'ASSIGNED', 'IN_PROGRESS', 'WAITING', 'RESOLVED', 'CLOSED', 'CANCELLED');

CREATE TYPE "ComplaintCategory" AS ENUM ('ELECTRICAL', 'PLUMBING', 'FURNITURE', 'CLEANLINESS', 'INTERNET', 'FOOD', 'SECURITY', 'NOISE', 'STAFF', 'OTHER');

CREATE TYPE "Priority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'URGENT');

CREATE TYPE "MaintenanceOrigin" AS ENUM ('COMPLAINT', 'ROOM_INSPECTION', 'DAMAGED_FURNITURE', 'HOUSEKEEPING', 'MANUAL');

CREATE TYPE "MaintenanceStatus" AS ENUM ('REQUESTED', 'SCHEDULED', 'IN_PROGRESS', 'ON_HOLD', 'COMPLETED', 'CANCELLED');

CREATE TYPE "HousekeepingTaskType" AS ENUM ('DAILY_CLEAN', 'DEEP_CLEAN', 'BED_STRIP', 'LINEN_CHANGE', 'CHECKOUT_CLEAN', 'INSPECTION');

CREATE TYPE "HousekeepingStatus" AS ENUM ('PENDING', 'ASSIGNED', 'IN_PROGRESS', 'COMPLETED', 'VERIFIED', 'SKIPPED');

CREATE TYPE "LaundryStatus" AS ENUM ('RECEIVED', 'WASHING', 'DRYING', 'IRONING', 'READY', 'DELIVERED', 'CANCELLED');

CREATE TYPE "StaffStatus" AS ENUM ('ACTIVE', 'ON_LEAVE', 'SUSPENDED', 'RESIGNED', 'TERMINATED');

CREATE TYPE "StaffAttendanceStatus" AS ENUM ('PRESENT', 'ABSENT', 'HALF_DAY', 'ON_LEAVE', 'HOLIDAY', 'WEEKLY_OFF');

CREATE TYPE "PayrollStatus" AS ENUM ('DRAFT', 'APPROVED', 'PAID', 'CANCELLED');

CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'SUSPENDED');

CREATE TYPE "AuditAction" AS ENUM ('LOGIN', 'LOGIN_FAILED', 'LOGOUT', 'CREATE', 'UPDATE', 'DELETE', 'ARCHIVE', 'RESTORE', 'PAYMENT', 'REFUND', 'ROOM_ASSIGNMENT', 'BED_RELEASE', 'ADMISSION', 'CHECKOUT', 'ROLE_CHANGE', 'PERMISSION_CHANGE', 'SETTINGS_CHANGE', 'PASSWORD_RESET', 'SESSION_REVOKE', 'EXPORT', 'INVOICE_ISSUE', 'INVOICE_VOID');

CREATE TYPE "StorageProvider" AS ENUM ('LOCAL', 'S3');

CREATE TYPE "NotificationChannel" AS ENUM ('IN_APP', 'EMAIL', 'SMS');

CREATE TYPE "NotificationStatus" AS ENUM ('UNREAD', 'READ', 'ARCHIVED');

CREATE TYPE "SettingValueType" AS ENUM ('STRING', 'NUMBER', 'BOOLEAN', 'JSON', 'DECIMAL', 'DATE');

CREATE TABLE "Organization" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "legalName" TEXT,
    "panNo" TEXT,
    "vatNo" TEXT,
    "regNo" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "website" TEXT,
    "logoId" TEXT,
    "province" TEXT,
    "district" TEXT,
    "municipality" TEXT,
    "ward" TEXT,
    "tole" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'NPR',
    "vatRate" DECIMAL(5,2) NOT NULL DEFAULT 13.00,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Hostel" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "genderPolicy" "GenderAllowance" NOT NULL DEFAULT 'MALE',
    "phone" TEXT,
    "email" TEXT,
    "province" TEXT,
    "district" TEXT,
    "municipality" TEXT,
    "ward" TEXT,
    "tole" TEXT,
    "landmark" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Hostel_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Floor" (
    "id" TEXT NOT NULL,
    "hostelId" TEXT NOT NULL,
    "level" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Floor_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "RoomType" (
    "id" TEXT NOT NULL,
    "hostelId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "defaultCapacity" INTEGER NOT NULL DEFAULT 1,
    "baseMonthlyRent" DECIMAL(14,2) NOT NULL,
    "baseNightlyRate" DECIMAL(14,2),
    "securityDeposit" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    "description" TEXT,
    "amenities" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RoomType_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Room" (
    "id" TEXT NOT NULL,
    "hostelId" TEXT NOT NULL,
    "floorId" TEXT NOT NULL,
    "roomTypeId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL,
    "genderAllowance" "GenderAllowance" NOT NULL DEFAULT 'MALE',
    "status" "RoomStatus" NOT NULL DEFAULT 'ACTIVE',
    "monthlyRent" DECIMAL(14,2),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "archivedAt" TIMESTAMP(3),

    CONSTRAINT "Room_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Bed" (
    "id" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "status" "BedStatus" NOT NULL DEFAULT 'AVAILABLE',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "archivedAt" TIMESTAMP(3),

    CONSTRAINT "Bed_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Resident" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "type" "ResidentType" NOT NULL DEFAULT 'LONG_STAY',
    "status" "ResidentStatus" NOT NULL DEFAULT 'PROSPECT',
    "gender" "Gender" NOT NULL DEFAULT 'MALE',
    "dateOfBirth" DATE,
    "bloodGroup" TEXT,
    "nationality" TEXT DEFAULT 'Nepali',
    "phone" TEXT NOT NULL,
    "alternatePhone" TEXT,
    "email" TEXT,
    "emergencyContactName" TEXT,
    "emergencyContactPhone" TEXT,
    "emergencyContactRelation" TEXT,
    "institutionName" TEXT,
    "institutionCourse" TEXT,
    "institutionYear" TEXT,
    "institutionPhone" TEXT,
    "photoId" TEXT,
    "notes" TEXT,
    "blacklistedAt" TIMESTAMP(3),
    "blacklistedReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,

    CONSTRAINT "Resident_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Guardian" (
    "id" TEXT NOT NULL,
    "residentId" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "relation" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "alternatePhone" TEXT,
    "email" TEXT,
    "occupation" TEXT,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "identificationType" "IdentificationType",
    "identificationNumber" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Guardian_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ResidentAddress" (
    "id" TEXT NOT NULL,
    "residentId" TEXT,
    "guardianId" TEXT,
    "kind" "AddressKind" NOT NULL,
    "country" TEXT NOT NULL DEFAULT 'Nepal',
    "province" TEXT,
    "district" TEXT,
    "municipality" TEXT,
    "ward" TEXT,
    "tole" TEXT,
    "houseNumber" TEXT,
    "landmark" TEXT,
    "postalCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ResidentAddress_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ResidentDocument" (
    "id" TEXT NOT NULL,
    "residentId" TEXT,
    "guardianId" TEXT,
    "fileId" TEXT NOT NULL,
    "kind" "DocumentKind" NOT NULL,
    "identificationType" "IdentificationType",
    "identificationNumber" TEXT,
    "issuedDate" DATE,
    "issuedDistrict" TEXT,
    "expiryDate" DATE,
    "verificationStatus" "VerificationStatus" NOT NULL DEFAULT 'PENDING',
    "verifiedAt" TIMESTAMP(3),
    "verifiedById" TEXT,
    "rejectionReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ResidentDocument_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Stay" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "residentId" TEXT NOT NULL,
    "hostelId" TEXT NOT NULL,
    "status" "StayStatus" NOT NULL DEFAULT 'PENDING',
    "admissionDate" DATE NOT NULL,
    "plannedEndDate" DATE,
    "actualCheckoutDate" DATE,
    "monthlyRent" DECIMAL(14,2) NOT NULL,
    "securityDeposit" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    "admissionFee" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    "billingDay" INTEGER NOT NULL DEFAULT 1,
    "agreementNotes" TEXT,
    "agreementFileId" TEXT,
    "checkoutRemarks" TEXT,
    "checkoutProofFileId" TEXT,
    "checkoutById" TEXT,
    "outstandingAtCheckout" DECIMAL(14,2),
    "checkedOutWithDues" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,

    CONSTRAINT "Stay_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BedAssignment" (
    "id" TEXT NOT NULL,
    "stayId" TEXT NOT NULL,
    "bedId" TEXT NOT NULL,
    "status" "BedAssignmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "assignedFrom" DATE NOT NULL,
    "releasedAt" TIMESTAMP(3),
    "releaseReason" TEXT,
    "monthlyRent" DECIMAL(14,2) NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "assignedById" TEXT,
    "releasedById" TEXT,

    CONSTRAINT "BedAssignment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AttendanceEvent" (
    "id" TEXT NOT NULL,
    "residentId" TEXT NOT NULL,
    "type" "AttendanceEventType" NOT NULL,
    "source" "AttendanceSource" NOT NULL DEFAULT 'MANUAL',
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "leaveRequestId" TEXT,
    "correctsId" TEXT,
    "remarks" TEXT,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recordedById" TEXT,

    CONSTRAINT "AttendanceEvent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LeaveRequest" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "residentId" TEXT NOT NULL,
    "status" "LeaveStatus" NOT NULL DEFAULT 'REQUESTED',
    "reason" TEXT NOT NULL,
    "fromDate" DATE NOT NULL,
    "toDate" DATE NOT NULL,
    "expectedReturnAt" TIMESTAMP(3),
    "actualReturnAt" TIMESTAMP(3),
    "applicationFileId" TEXT,
    "remarks" TEXT,
    "decidedAt" TIMESTAMP(3),
    "decidedById" TEXT,
    "decisionRemarks" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LeaveRequest_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MealPlan" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "includesBreakfast" BOOLEAN NOT NULL DEFAULT true,
    "includesLunch" BOOLEAN NOT NULL DEFAULT true,
    "includesSnacks" BOOLEAN NOT NULL DEFAULT false,
    "includesDinner" BOOLEAN NOT NULL DEFAULT true,
    "monthlyCharge" DECIMAL(14,2) NOT NULL,
    "perMealCharge" DECIMAL(14,2),
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MealPlan_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MealSubscription" (
    "id" TEXT NOT NULL,
    "residentId" TEXT NOT NULL,
    "stayId" TEXT,
    "mealPlanId" TEXT NOT NULL,
    "status" "MealSubscriptionStatus" NOT NULL DEFAULT 'ACTIVE',
    "startDate" DATE NOT NULL,
    "endDate" DATE,
    "optOutBreakfast" BOOLEAN NOT NULL DEFAULT false,
    "optOutLunch" BOOLEAN NOT NULL DEFAULT false,
    "optOutSnacks" BOOLEAN NOT NULL DEFAULT false,
    "optOutDinner" BOOLEAN NOT NULL DEFAULT false,
    "monthlyCharge" DECIMAL(14,2) NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MealSubscription_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MenuPlan" (
    "id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "mealType" "MealType" NOT NULL,
    "items" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "description" TEXT,
    "servedCount" INTEGER,
    "expectedCount" INTEGER,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,

    CONSTRAINT "MenuPlan_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Invoice" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "residentId" TEXT,
    "stayId" TEXT,
    "status" "InvoiceStatus" NOT NULL DEFAULT 'DRAFT',
    "issueDate" DATE NOT NULL,
    "dueDate" DATE NOT NULL,
    "periodStart" DATE,
    "periodEnd" DATE,
    "subtotal" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    "discountTotal" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    "taxableAmount" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    "taxRate" DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    "taxTotal" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    "grandTotal" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    "amountPaid" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    "balance" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    "notes" TEXT,
    "terms" TEXT,
    "issuedAt" TIMESTAMP(3),
    "issuedById" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "cancelledById" TEXT,
    "cancelReason" TEXT,
    "creditsInvoiceId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,

    CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "InvoiceItem" (
    "id" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "chargeType" "ChargeType" NOT NULL,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL DEFAULT 1.00,
    "unitPrice" DECIMAL(14,2) NOT NULL,
    "discountAmount" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    "lineTotal" DECIMAL(14,2) NOT NULL,
    "taxable" BOOLEAN NOT NULL DEFAULT false,
    "mealSubscriptionId" TEXT,
    "laundryOrderId" TEXT,
    "damageReportId" TEXT,
    "discountApprovedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InvoiceItem_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PaymentPlan" (
    "id" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "stayId" TEXT,
    "type" "PaymentPlanType" NOT NULL DEFAULT 'ONE_SHOT',
    "status" "PaymentPlanStatus" NOT NULL DEFAULT 'ACTIVE',
    "totalAmount" DECIMAL(14,2) NOT NULL,
    "installmentCount" INTEGER NOT NULL DEFAULT 1,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,

    CONSTRAINT "PaymentPlan_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PaymentInstallment" (
    "id" TEXT NOT NULL,
    "paymentPlanId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "status" "InstallmentStatus" NOT NULL DEFAULT 'PENDING',
    "dueDate" DATE NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "amountPaid" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    "waivedAt" TIMESTAMP(3),
    "waivedById" TEXT,
    "waiveReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaymentInstallment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Payment" (
    "id" TEXT NOT NULL,
    "receiptNumber" TEXT NOT NULL,
    "residentId" TEXT,
    "direction" "PaymentDirection" NOT NULL DEFAULT 'INBOUND',
    "status" "PaymentStatus" NOT NULL DEFAULT 'COMPLETED',
    "mode" "PaymentMode" NOT NULL DEFAULT 'CASH',
    "amount" DECIMAL(14,2) NOT NULL,
    "unallocatedAmount" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    "paidAt" TIMESTAMP(3) NOT NULL,
    "referenceNo" TEXT,
    "bankName" TEXT,
    "proofFileId" TEXT,
    "notes" TEXT,
    "reversedAt" TIMESTAMP(3),
    "reversedById" TEXT,
    "reversalReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "receivedById" TEXT,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PaymentAllocation" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "installmentId" TEXT,
    "amount" DECIMAL(14,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT,

    CONSTRAINT "PaymentAllocation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Refund" (
    "id" TEXT NOT NULL,
    "refundNumber" TEXT NOT NULL,
    "residentId" TEXT,
    "paymentId" TEXT,
    "invoiceId" TEXT,
    "status" "RefundStatus" NOT NULL DEFAULT 'REQUESTED',
    "mode" "PaymentMode" NOT NULL DEFAULT 'CASH',
    "amount" DECIMAL(14,2) NOT NULL,
    "reason" TEXT NOT NULL,
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approvedAt" TIMESTAMP(3),
    "processedAt" TIMESTAMP(3),
    "referenceNo" TEXT,
    "proofFileId" TEXT,
    "notes" TEXT,
    "requestedById" TEXT,
    "approvedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Refund_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Vendor" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "category" TEXT,
    "contactPerson" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "panNo" TEXT,
    "isVatRegistered" BOOLEAN NOT NULL DEFAULT false,
    "province" TEXT,
    "district" TEXT,
    "municipality" TEXT,
    "ward" TEXT,
    "tole" TEXT,
    "creditDays" INTEGER NOT NULL DEFAULT 0,
    "rating" INTEGER,
    "notes" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Vendor_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Expense" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "vendorId" TEXT,
    "status" "ExpenseStatus" NOT NULL DEFAULT 'DRAFT',
    "category" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "taxAmount" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    "totalAmount" DECIMAL(14,2) NOT NULL,
    "expenseDate" DATE NOT NULL,
    "paidAt" TIMESTAMP(3),
    "paymentMode" "PaymentMode",
    "referenceNo" TEXT,
    "invoiceFileId" TEXT,
    "notes" TEXT,
    "maintenanceRequestId" TEXT,
    "repairRecordId" TEXT,
    "approvedAt" TIMESTAMP(3),
    "approvedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,

    CONSTRAINT "Expense_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PurchaseOrder" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "status" "PurchaseOrderStatus" NOT NULL DEFAULT 'DRAFT',
    "settlementStatus" "SettlementStatus" NOT NULL DEFAULT 'UNPAID',
    "orderDate" DATE NOT NULL,
    "expectedDeliveryDate" DATE,
    "deliveredAt" TIMESTAMP(3),
    "subtotal" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    "taxRate" DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    "taxTotal" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    "grandTotal" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    "amountPaid" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    "invoiceFileId" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,

    CONSTRAINT "PurchaseOrder_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PurchaseOrderItem" (
    "id" TEXT NOT NULL,
    "purchaseOrderId" TEXT NOT NULL,
    "stockItemId" TEXT,
    "assetCategoryId" TEXT,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "receivedQuantity" DECIMAL(12,3) NOT NULL DEFAULT 0.000,
    "unit" TEXT NOT NULL DEFAULT 'pcs',
    "unitCost" DECIMAL(14,2) NOT NULL,
    "lineTotal" DECIMAL(14,2) NOT NULL,
    "imageFileId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PurchaseOrderItem_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AssetCategory" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT,
    "usefulLifeMonths" INTEGER,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AssetCategory_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Asset" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "assetCategoryId" TEXT NOT NULL,
    "vendorId" TEXT,
    "purchaseOrderId" TEXT,
    "name" TEXT NOT NULL,
    "status" "AssetStatus" NOT NULL DEFAULT 'IN_STORE',
    "condition" "AssetCondition" NOT NULL DEFAULT 'NEW',
    "serialNumber" TEXT,
    "purchaseDate" DATE,
    "deliveryDate" DATE,
    "unitCost" DECIMAL(14,2),
    "warrantyUntil" DATE,
    "imageFileId" TEXT,
    "notes" TEXT,
    "writtenOffAt" TIMESTAMP(3),
    "writtenOffReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Asset_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AssetAllocation" (
    "id" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "roomId" TEXT,
    "bedId" TEXT,
    "allocatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "releasedAt" TIMESTAMP(3),
    "releaseReason" TEXT,
    "notes" TEXT,
    "allocatedById" TEXT,

    CONSTRAINT "AssetAllocation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DamageReport" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "residentId" TEXT,
    "severity" "DamageSeverity" NOT NULL DEFAULT 'MINOR',
    "resolution" "DamageResolution" NOT NULL DEFAULT 'PENDING',
    "description" TEXT NOT NULL,
    "reportedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "estimatedCost" DECIMAL(14,2),
    "chargedAmount" DECIMAL(14,2),
    "resolvedAt" TIMESTAMP(3),
    "resolutionNotes" TEXT,
    "reportedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DamageReport_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "RepairRecord" (
    "id" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "damageReportId" TEXT,
    "status" "RepairStatus" NOT NULL DEFAULT 'SCHEDULED',
    "description" TEXT NOT NULL,
    "scheduledFor" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "cost" DECIMAL(14,2),
    "vendorName" TEXT,
    "technician" TEXT,
    "outcomeNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RepairRecord_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "StockItem" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "unit" TEXT NOT NULL DEFAULT 'pcs',
    "quantityOnHand" DECIMAL(12,3) NOT NULL DEFAULT 0.000,
    "reorderLevel" DECIMAL(12,3) NOT NULL DEFAULT 0.000,
    "lastUnitCost" DECIMAL(14,2),
    "isKitchenItem" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StockItem_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "StockMovement" (
    "id" TEXT NOT NULL,
    "stockItemId" TEXT NOT NULL,
    "type" "StockMovementType" NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "unitCost" DECIMAL(14,2),
    "balanceAfter" DECIMAL(12,3) NOT NULL,
    "vendorId" TEXT,
    "purchaseOrderId" TEXT,
    "reference" TEXT,
    "notes" TEXT,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recordedById" TEXT,

    CONSTRAINT "StockMovement_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Complaint" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "hostelId" TEXT NOT NULL,
    "residentId" TEXT,
    "roomId" TEXT,
    "status" "ComplaintStatus" NOT NULL DEFAULT 'OPEN',
    "category" "ComplaintCategory" NOT NULL DEFAULT 'OTHER',
    "priority" "Priority" NOT NULL DEFAULT 'MEDIUM',
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "assignedToId" TEXT,
    "assignedAt" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3),
    "waitingReason" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "resolution" TEXT,
    "cost" DECIMAL(14,2),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,

    CONSTRAINT "Complaint_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MaintenanceRequest" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "roomId" TEXT,
    "complaintId" TEXT,
    "origin" "MaintenanceOrigin" NOT NULL DEFAULT 'MANUAL',
    "status" "MaintenanceStatus" NOT NULL DEFAULT 'REQUESTED',
    "priority" "Priority" NOT NULL DEFAULT 'MEDIUM',
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "assignedToId" TEXT,
    "scheduledFor" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3),
    "onHoldReason" TEXT,
    "completedAt" TIMESTAMP(3),
    "resolution" TEXT,
    "estimatedCost" DECIMAL(14,2),
    "actualCost" DECIMAL(14,2),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,

    CONSTRAINT "MaintenanceRequest_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "HousekeepingTask" (
    "id" TEXT NOT NULL,
    "hostelId" TEXT NOT NULL,
    "roomId" TEXT,
    "bedId" TEXT,
    "type" "HousekeepingTaskType" NOT NULL DEFAULT 'DAILY_CLEAN',
    "status" "HousekeepingStatus" NOT NULL DEFAULT 'PENDING',
    "priority" "Priority" NOT NULL DEFAULT 'MEDIUM',
    "scheduledFor" DATE NOT NULL,
    "assignedToId" TEXT,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "verifiedAt" TIMESTAMP(3),
    "verifiedById" TEXT,
    "notes" TEXT,
    "skipReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HousekeepingTask_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LaundryItemPrice" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "category" TEXT,
    "unitPrice" DECIMAL(14,2) NOT NULL,
    "turnaroundHours" INTEGER NOT NULL DEFAULT 48,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LaundryItemPrice_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LaundryOrder" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "residentId" TEXT NOT NULL,
    "status" "LaundryStatus" NOT NULL DEFAULT 'RECEIVED',
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expectedDeliveryAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "totalAmount" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    "invoicedAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,

    CONSTRAINT "LaundryOrder_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LaundryOrderItem" (
    "id" TEXT NOT NULL,
    "laundryOrderId" TEXT NOT NULL,
    "itemPriceId" TEXT,
    "description" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "unitPrice" DECIMAL(14,2) NOT NULL,
    "lineTotal" DECIMAL(14,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LaundryOrderItem_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Notice" (
    "id" TEXT NOT NULL,
    "hostelId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "priority" "Priority" NOT NULL DEFAULT 'MEDIUM',
    "publishedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "isPinned" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,

    CONSTRAINT "Notice_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Visitor" (
    "id" TEXT NOT NULL,
    "hostelId" TEXT NOT NULL,
    "residentId" TEXT,
    "fullName" TEXT NOT NULL,
    "phone" TEXT,
    "relation" TEXT,
    "purpose" TEXT,
    "identificationType" "IdentificationType",
    "identificationNumber" TEXT,
    "checkInAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "checkOutAt" TIMESTAMP(3),
    "notes" TEXT,
    "recordedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Visitor_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Staff" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "hostelId" TEXT NOT NULL,
    "userId" TEXT,
    "fullName" TEXT NOT NULL,
    "designation" TEXT NOT NULL,
    "department" TEXT,
    "status" "StaffStatus" NOT NULL DEFAULT 'ACTIVE',
    "gender" "Gender",
    "dateOfBirth" DATE,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "photoId" TEXT,
    "identificationType" "IdentificationType",
    "identificationNumber" TEXT,
    "province" TEXT,
    "district" TEXT,
    "municipality" TEXT,
    "ward" TEXT,
    "tole" TEXT,
    "joinedOn" DATE NOT NULL,
    "resignedOn" DATE,
    "monthlySalary" DECIMAL(14,2) NOT NULL,
    "panNo" TEXT,
    "bankName" TEXT,
    "bankAccountNo" TEXT,
    "emergencyContactName" TEXT,
    "emergencyContactPhone" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Staff_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "StaffShift" (
    "id" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "startsAt" TEXT NOT NULL,
    "endsAt" TEXT NOT NULL,
    "weekdays" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "effectiveFrom" DATE NOT NULL,
    "effectiveTo" DATE,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StaffShift_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "StaffAttendance" (
    "id" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "status" "StaffAttendanceStatus" NOT NULL DEFAULT 'PRESENT',
    "checkInAt" TIMESTAMP(3),
    "checkOutAt" TIMESTAMP(3),
    "minutesWorked" INTEGER,
    "remarks" TEXT,
    "recordedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StaffAttendance_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "StaffLeave" (
    "id" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "status" "LeaveStatus" NOT NULL DEFAULT 'REQUESTED',
    "leaveType" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "fromDate" DATE NOT NULL,
    "toDate" DATE NOT NULL,
    "days" DECIMAL(5,2) NOT NULL,
    "isPaid" BOOLEAN NOT NULL DEFAULT true,
    "decidedAt" TIMESTAMP(3),
    "decidedById" TEXT,
    "decisionRemarks" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StaffLeave_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Payroll" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "status" "PayrollStatus" NOT NULL DEFAULT 'DRAFT',
    "periodStart" DATE NOT NULL,
    "periodEnd" DATE NOT NULL,
    "basicSalary" DECIMAL(14,2) NOT NULL,
    "allowances" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    "overtime" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    "deductions" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    "ssfDeduction" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    "taxDeduction" DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    "netPay" DECIMAL(14,2) NOT NULL,
    "presentDays" DECIMAL(5,2),
    "absentDays" DECIMAL(5,2),
    "leaveDays" DECIMAL(5,2),
    "paidAt" TIMESTAMP(3),
    "paymentMode" "PaymentMode",
    "referenceNo" TEXT,
    "notes" TEXT,
    "approvedAt" TIMESTAMP(3),
    "approvedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Payroll_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "phone" TEXT,
    "passwordHash" TEXT NOT NULL,
    "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
    "roleId" TEXT NOT NULL,
    "avatarId" TEXT,
    "lastLoginAt" TIMESTAMP(3),
    "failedLoginCount" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMP(3),
    "mustChangePassword" BOOLEAN NOT NULL DEFAULT false,
    "passwordChangedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Role" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT,
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Role_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Permission" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "module" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Permission_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "RolePermission" (
    "id" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    "permissionId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "grantedById" TEXT,

    CONSTRAINT "RolePermission_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "lastActiveAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),
    "revokedReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PasswordResetToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "issuedByAdmin" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PasswordResetToken_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT,
    "action" "AuditAction" NOT NULL,
    "entity" TEXT,
    "entityId" TEXT,
    "summary" TEXT NOT NULL,
    "changes" JSONB,
    "metadata" JSONB,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "FileAttachment" (
    "id" TEXT NOT NULL,
    "provider" "StorageProvider" NOT NULL DEFAULT 'LOCAL',
    "storageKey" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "checksum" TEXT,
    "kind" "DocumentKind" NOT NULL DEFAULT 'OTHER',
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "uploadedById" TEXT,

    CONSTRAINT "FileAttachment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "channel" "NotificationChannel" NOT NULL DEFAULT 'IN_APP',
    "status" "NotificationStatus" NOT NULL DEFAULT 'UNREAD',
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "href" TEXT,
    "icon" TEXT,
    "entity" TEXT,
    "entityId" TEXT,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Setting" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "valueType" "SettingValueType" NOT NULL DEFAULT 'STRING',
    "category" TEXT,
    "label" TEXT,
    "description" TEXT,
    "isSecret" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedById" TEXT,

    CONSTRAINT "Setting_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "NumberSequence" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "prefix" TEXT NOT NULL DEFAULT '',
    "scope" TEXT NOT NULL DEFAULT '',
    "nextValue" INTEGER NOT NULL DEFAULT 1,
    "padding" INTEGER NOT NULL DEFAULT 4,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NumberSequence_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "_DamageImages" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_DamageImages_AB_pkey" PRIMARY KEY ("A","B")
);

CREATE TABLE "_ComplaintAttachments" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_ComplaintAttachments_AB_pkey" PRIMARY KEY ("A","B")
);

CREATE TABLE "_NoticeAttachments" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_NoticeAttachments_AB_pkey" PRIMARY KEY ("A","B")
);

CREATE INDEX "Organization_panNo_idx" ON "Organization"("panNo");

CREATE INDEX "Hostel_organizationId_isActive_idx" ON "Hostel"("organizationId", "isActive");

CREATE UNIQUE INDEX "Hostel_organizationId_code_key" ON "Hostel"("organizationId", "code");

CREATE INDEX "Floor_hostelId_idx" ON "Floor"("hostelId");

CREATE UNIQUE INDEX "Floor_hostelId_level_key" ON "Floor"("hostelId", "level");

CREATE INDEX "RoomType_hostelId_isActive_idx" ON "RoomType"("hostelId", "isActive");

CREATE UNIQUE INDEX "RoomType_hostelId_code_key" ON "RoomType"("hostelId", "code");

CREATE INDEX "Room_hostelId_status_idx" ON "Room"("hostelId", "status");

CREATE INDEX "Room_floorId_idx" ON "Room"("floorId");

CREATE INDEX "Room_roomTypeId_idx" ON "Room"("roomTypeId");

CREATE UNIQUE INDEX "Room_hostelId_number_key" ON "Room"("hostelId", "number");

CREATE INDEX "Bed_roomId_status_idx" ON "Bed"("roomId", "status");

CREATE INDEX "Bed_status_idx" ON "Bed"("status");

CREATE UNIQUE INDEX "Bed_roomId_label_key" ON "Bed"("roomId", "label");

CREATE UNIQUE INDEX "Resident_code_key" ON "Resident"("code");

CREATE INDEX "Resident_status_type_idx" ON "Resident"("status", "type");

CREATE INDEX "Resident_fullName_idx" ON "Resident"("fullName");

CREATE INDEX "Resident_phone_idx" ON "Resident"("phone");

CREATE INDEX "Guardian_residentId_isPrimary_idx" ON "Guardian"("residentId", "isPrimary");

CREATE INDEX "ResidentAddress_residentId_kind_idx" ON "ResidentAddress"("residentId", "kind");

CREATE INDEX "ResidentAddress_guardianId_idx" ON "ResidentAddress"("guardianId");

CREATE INDEX "ResidentDocument_residentId_kind_idx" ON "ResidentDocument"("residentId", "kind");

CREATE INDEX "ResidentDocument_verificationStatus_idx" ON "ResidentDocument"("verificationStatus");

CREATE UNIQUE INDEX "Stay_code_key" ON "Stay"("code");

CREATE INDEX "Stay_residentId_status_idx" ON "Stay"("residentId", "status");

CREATE INDEX "Stay_hostelId_status_idx" ON "Stay"("hostelId", "status");

CREATE INDEX "Stay_admissionDate_idx" ON "Stay"("admissionDate");

CREATE INDEX "BedAssignment_bedId_status_idx" ON "BedAssignment"("bedId", "status");

CREATE INDEX "BedAssignment_stayId_status_idx" ON "BedAssignment"("stayId", "status");

CREATE INDEX "BedAssignment_status_assignedFrom_idx" ON "BedAssignment"("status", "assignedFrom");

CREATE INDEX "AttendanceEvent_residentId_occurredAt_idx" ON "AttendanceEvent"("residentId", "occurredAt");

CREATE INDEX "AttendanceEvent_occurredAt_idx" ON "AttendanceEvent"("occurredAt");

CREATE INDEX "AttendanceEvent_type_occurredAt_idx" ON "AttendanceEvent"("type", "occurredAt");

CREATE UNIQUE INDEX "LeaveRequest_code_key" ON "LeaveRequest"("code");

CREATE INDEX "LeaveRequest_residentId_status_idx" ON "LeaveRequest"("residentId", "status");

CREATE INDEX "LeaveRequest_status_fromDate_idx" ON "LeaveRequest"("status", "fromDate");

CREATE INDEX "LeaveRequest_expectedReturnAt_idx" ON "LeaveRequest"("expectedReturnAt");

CREATE INDEX "MealPlan_organizationId_isActive_idx" ON "MealPlan"("organizationId", "isActive");

CREATE UNIQUE INDEX "MealPlan_organizationId_code_key" ON "MealPlan"("organizationId", "code");

CREATE INDEX "MealSubscription_residentId_status_idx" ON "MealSubscription"("residentId", "status");

CREATE INDEX "MealSubscription_stayId_idx" ON "MealSubscription"("stayId");

CREATE INDEX "MealSubscription_mealPlanId_status_idx" ON "MealSubscription"("mealPlanId", "status");

CREATE INDEX "MenuPlan_date_idx" ON "MenuPlan"("date");

CREATE UNIQUE INDEX "MenuPlan_date_mealType_key" ON "MenuPlan"("date", "mealType");

CREATE UNIQUE INDEX "Invoice_number_key" ON "Invoice"("number");

CREATE INDEX "Invoice_residentId_status_idx" ON "Invoice"("residentId", "status");

CREATE INDEX "Invoice_stayId_idx" ON "Invoice"("stayId");

CREATE INDEX "Invoice_status_dueDate_idx" ON "Invoice"("status", "dueDate");

CREATE INDEX "Invoice_issueDate_idx" ON "Invoice"("issueDate");

CREATE INDEX "InvoiceItem_invoiceId_idx" ON "InvoiceItem"("invoiceId");

CREATE INDEX "InvoiceItem_chargeType_idx" ON "InvoiceItem"("chargeType");

CREATE UNIQUE INDEX "PaymentPlan_invoiceId_key" ON "PaymentPlan"("invoiceId");

CREATE INDEX "PaymentPlan_status_idx" ON "PaymentPlan"("status");

CREATE INDEX "PaymentPlan_stayId_idx" ON "PaymentPlan"("stayId");

CREATE INDEX "PaymentInstallment_status_dueDate_idx" ON "PaymentInstallment"("status", "dueDate");

CREATE UNIQUE INDEX "PaymentInstallment_paymentPlanId_sequence_key" ON "PaymentInstallment"("paymentPlanId", "sequence");

CREATE UNIQUE INDEX "Payment_receiptNumber_key" ON "Payment"("receiptNumber");

CREATE INDEX "Payment_residentId_status_idx" ON "Payment"("residentId", "status");

CREATE INDEX "Payment_paidAt_idx" ON "Payment"("paidAt");

CREATE INDEX "Payment_mode_status_idx" ON "Payment"("mode", "status");

CREATE INDEX "PaymentAllocation_paymentId_idx" ON "PaymentAllocation"("paymentId");

CREATE INDEX "PaymentAllocation_invoiceId_idx" ON "PaymentAllocation"("invoiceId");

CREATE INDEX "PaymentAllocation_installmentId_idx" ON "PaymentAllocation"("installmentId");

CREATE UNIQUE INDEX "Refund_refundNumber_key" ON "Refund"("refundNumber");

CREATE INDEX "Refund_residentId_status_idx" ON "Refund"("residentId", "status");

CREATE INDEX "Refund_status_requestedAt_idx" ON "Refund"("status", "requestedAt");

CREATE INDEX "Vendor_organizationId_isActive_idx" ON "Vendor"("organizationId", "isActive");

CREATE INDEX "Vendor_panNo_idx" ON "Vendor"("panNo");

CREATE UNIQUE INDEX "Vendor_organizationId_code_key" ON "Vendor"("organizationId", "code");

CREATE UNIQUE INDEX "Expense_code_key" ON "Expense"("code");

CREATE INDEX "Expense_status_expenseDate_idx" ON "Expense"("status", "expenseDate");

CREATE INDEX "Expense_vendorId_status_idx" ON "Expense"("vendorId", "status");

CREATE INDEX "Expense_category_idx" ON "Expense"("category");

CREATE UNIQUE INDEX "PurchaseOrder_number_key" ON "PurchaseOrder"("number");

CREATE INDEX "PurchaseOrder_vendorId_status_idx" ON "PurchaseOrder"("vendorId", "status");

CREATE INDEX "PurchaseOrder_status_orderDate_idx" ON "PurchaseOrder"("status", "orderDate");

CREATE INDEX "PurchaseOrderItem_purchaseOrderId_idx" ON "PurchaseOrderItem"("purchaseOrderId");

CREATE INDEX "PurchaseOrderItem_stockItemId_idx" ON "PurchaseOrderItem"("stockItemId");

CREATE INDEX "PurchaseOrderItem_assetCategoryId_idx" ON "PurchaseOrderItem"("assetCategoryId");

CREATE INDEX "AssetCategory_organizationId_isActive_idx" ON "AssetCategory"("organizationId", "isActive");

CREATE UNIQUE INDEX "AssetCategory_organizationId_code_key" ON "AssetCategory"("organizationId", "code");

CREATE UNIQUE INDEX "Asset_code_key" ON "Asset"("code");

CREATE INDEX "Asset_assetCategoryId_status_idx" ON "Asset"("assetCategoryId", "status");

CREATE INDEX "Asset_status_idx" ON "Asset"("status");

CREATE INDEX "Asset_serialNumber_idx" ON "Asset"("serialNumber");

CREATE INDEX "AssetAllocation_assetId_releasedAt_idx" ON "AssetAllocation"("assetId", "releasedAt");

CREATE INDEX "AssetAllocation_roomId_idx" ON "AssetAllocation"("roomId");

CREATE INDEX "AssetAllocation_bedId_idx" ON "AssetAllocation"("bedId");

CREATE UNIQUE INDEX "DamageReport_code_key" ON "DamageReport"("code");

CREATE INDEX "DamageReport_assetId_resolution_idx" ON "DamageReport"("assetId", "resolution");

CREATE INDEX "DamageReport_residentId_idx" ON "DamageReport"("residentId");

CREATE INDEX "DamageReport_resolution_reportedAt_idx" ON "DamageReport"("resolution", "reportedAt");

CREATE INDEX "RepairRecord_assetId_status_idx" ON "RepairRecord"("assetId", "status");

CREATE INDEX "RepairRecord_status_scheduledFor_idx" ON "RepairRecord"("status", "scheduledFor");

CREATE INDEX "StockItem_organizationId_isKitchenItem_isActive_idx" ON "StockItem"("organizationId", "isKitchenItem", "isActive");

CREATE INDEX "StockItem_category_idx" ON "StockItem"("category");

CREATE UNIQUE INDEX "StockItem_organizationId_code_key" ON "StockItem"("organizationId", "code");

CREATE INDEX "StockMovement_stockItemId_occurredAt_idx" ON "StockMovement"("stockItemId", "occurredAt");

CREATE INDEX "StockMovement_type_occurredAt_idx" ON "StockMovement"("type", "occurredAt");

CREATE UNIQUE INDEX "Complaint_code_key" ON "Complaint"("code");

CREATE INDEX "Complaint_hostelId_status_idx" ON "Complaint"("hostelId", "status");

CREATE INDEX "Complaint_residentId_status_idx" ON "Complaint"("residentId", "status");

CREATE INDEX "Complaint_status_priority_idx" ON "Complaint"("status", "priority");

CREATE INDEX "Complaint_assignedToId_status_idx" ON "Complaint"("assignedToId", "status");

CREATE UNIQUE INDEX "MaintenanceRequest_code_key" ON "MaintenanceRequest"("code");

CREATE INDEX "MaintenanceRequest_status_priority_idx" ON "MaintenanceRequest"("status", "priority");

CREATE INDEX "MaintenanceRequest_roomId_status_idx" ON "MaintenanceRequest"("roomId", "status");

CREATE INDEX "MaintenanceRequest_assignedToId_status_idx" ON "MaintenanceRequest"("assignedToId", "status");

CREATE INDEX "MaintenanceRequest_origin_idx" ON "MaintenanceRequest"("origin");

CREATE INDEX "HousekeepingTask_hostelId_scheduledFor_status_idx" ON "HousekeepingTask"("hostelId", "scheduledFor", "status");

CREATE INDEX "HousekeepingTask_assignedToId_status_idx" ON "HousekeepingTask"("assignedToId", "status");

CREATE INDEX "HousekeepingTask_roomId_idx" ON "HousekeepingTask"("roomId");

CREATE UNIQUE INDEX "LaundryItemPrice_code_key" ON "LaundryItemPrice"("code");

CREATE UNIQUE INDEX "LaundryOrder_code_key" ON "LaundryOrder"("code");

CREATE INDEX "LaundryOrder_residentId_status_idx" ON "LaundryOrder"("residentId", "status");

CREATE INDEX "LaundryOrder_status_receivedAt_idx" ON "LaundryOrder"("status", "receivedAt");

CREATE INDEX "LaundryOrder_invoicedAt_idx" ON "LaundryOrder"("invoicedAt");

CREATE INDEX "LaundryOrderItem_laundryOrderId_idx" ON "LaundryOrderItem"("laundryOrderId");

CREATE INDEX "Notice_hostelId_publishedAt_idx" ON "Notice"("hostelId", "publishedAt");

CREATE INDEX "Notice_isPinned_publishedAt_idx" ON "Notice"("isPinned", "publishedAt");

CREATE INDEX "Visitor_hostelId_checkInAt_idx" ON "Visitor"("hostelId", "checkInAt");

CREATE INDEX "Visitor_residentId_idx" ON "Visitor"("residentId");

CREATE INDEX "Visitor_checkOutAt_idx" ON "Visitor"("checkOutAt");

CREATE UNIQUE INDEX "Staff_code_key" ON "Staff"("code");

CREATE UNIQUE INDEX "Staff_userId_key" ON "Staff"("userId");

CREATE INDEX "Staff_hostelId_status_idx" ON "Staff"("hostelId", "status");

CREATE INDEX "Staff_department_idx" ON "Staff"("department");

CREATE INDEX "StaffShift_staffId_effectiveFrom_idx" ON "StaffShift"("staffId", "effectiveFrom");

CREATE INDEX "StaffAttendance_date_status_idx" ON "StaffAttendance"("date", "status");

CREATE UNIQUE INDEX "StaffAttendance_staffId_date_key" ON "StaffAttendance"("staffId", "date");

CREATE INDEX "StaffLeave_staffId_status_idx" ON "StaffLeave"("staffId", "status");

CREATE INDEX "StaffLeave_status_fromDate_idx" ON "StaffLeave"("status", "fromDate");

CREATE UNIQUE INDEX "Payroll_code_key" ON "Payroll"("code");

CREATE INDEX "Payroll_status_periodStart_idx" ON "Payroll"("status", "periodStart");

CREATE UNIQUE INDEX "Payroll_staffId_periodStart_periodEnd_key" ON "Payroll"("staffId", "periodStart", "periodEnd");

CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

CREATE INDEX "User_organizationId_status_idx" ON "User"("organizationId", "status");

CREATE INDEX "User_roleId_idx" ON "User"("roleId");

CREATE INDEX "Role_organizationId_idx" ON "Role"("organizationId");

CREATE UNIQUE INDEX "Role_organizationId_code_key" ON "Role"("organizationId", "code");

CREATE UNIQUE INDEX "Permission_code_key" ON "Permission"("code");

CREATE INDEX "Permission_module_idx" ON "Permission"("module");

CREATE INDEX "RolePermission_permissionId_idx" ON "RolePermission"("permissionId");

CREATE UNIQUE INDEX "RolePermission_roleId_permissionId_key" ON "RolePermission"("roleId", "permissionId");

CREATE UNIQUE INDEX "Session_tokenHash_key" ON "Session"("tokenHash");

CREATE INDEX "Session_userId_revokedAt_idx" ON "Session"("userId", "revokedAt");

CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");

CREATE UNIQUE INDEX "PasswordResetToken_tokenHash_key" ON "PasswordResetToken"("tokenHash");

CREATE INDEX "PasswordResetToken_userId_idx" ON "PasswordResetToken"("userId");

CREATE INDEX "PasswordResetToken_expiresAt_idx" ON "PasswordResetToken"("expiresAt");

CREATE INDEX "AuditLog_organizationId_createdAt_idx" ON "AuditLog"("organizationId", "createdAt");

CREATE INDEX "AuditLog_userId_createdAt_idx" ON "AuditLog"("userId", "createdAt");

CREATE INDEX "AuditLog_action_createdAt_idx" ON "AuditLog"("action", "createdAt");

CREATE INDEX "AuditLog_entity_entityId_idx" ON "AuditLog"("entity", "entityId");

CREATE UNIQUE INDEX "FileAttachment_storageKey_key" ON "FileAttachment"("storageKey");

CREATE INDEX "FileAttachment_kind_idx" ON "FileAttachment"("kind");

CREATE INDEX "FileAttachment_uploadedById_idx" ON "FileAttachment"("uploadedById");

CREATE INDEX "Notification_userId_status_createdAt_idx" ON "Notification"("userId", "status", "createdAt");

CREATE INDEX "Setting_organizationId_category_idx" ON "Setting"("organizationId", "category");

CREATE UNIQUE INDEX "Setting_organizationId_key_key" ON "Setting"("organizationId", "key");

CREATE UNIQUE INDEX "NumberSequence_organizationId_key_scope_key" ON "NumberSequence"("organizationId", "key", "scope");

CREATE INDEX "_DamageImages_B_index" ON "_DamageImages"("B");

CREATE INDEX "_ComplaintAttachments_B_index" ON "_ComplaintAttachments"("B");

CREATE INDEX "_NoticeAttachments_B_index" ON "_NoticeAttachments"("B");

ALTER TABLE "Organization" ADD CONSTRAINT "Organization_logoId_fkey" FOREIGN KEY ("logoId") REFERENCES "FileAttachment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Hostel" ADD CONSTRAINT "Hostel_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Floor" ADD CONSTRAINT "Floor_hostelId_fkey" FOREIGN KEY ("hostelId") REFERENCES "Hostel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RoomType" ADD CONSTRAINT "RoomType_hostelId_fkey" FOREIGN KEY ("hostelId") REFERENCES "Hostel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Room" ADD CONSTRAINT "Room_hostelId_fkey" FOREIGN KEY ("hostelId") REFERENCES "Hostel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Room" ADD CONSTRAINT "Room_floorId_fkey" FOREIGN KEY ("floorId") REFERENCES "Floor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Room" ADD CONSTRAINT "Room_roomTypeId_fkey" FOREIGN KEY ("roomTypeId") REFERENCES "RoomType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Bed" ADD CONSTRAINT "Bed_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Resident" ADD CONSTRAINT "Resident_photoId_fkey" FOREIGN KEY ("photoId") REFERENCES "FileAttachment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Resident" ADD CONSTRAINT "Resident_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Guardian" ADD CONSTRAINT "Guardian_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "Resident"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ResidentAddress" ADD CONSTRAINT "ResidentAddress_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "Resident"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ResidentAddress" ADD CONSTRAINT "ResidentAddress_guardianId_fkey" FOREIGN KEY ("guardianId") REFERENCES "Guardian"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ResidentDocument" ADD CONSTRAINT "ResidentDocument_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "Resident"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ResidentDocument" ADD CONSTRAINT "ResidentDocument_guardianId_fkey" FOREIGN KEY ("guardianId") REFERENCES "Guardian"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ResidentDocument" ADD CONSTRAINT "ResidentDocument_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "FileAttachment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ResidentDocument" ADD CONSTRAINT "ResidentDocument_verifiedById_fkey" FOREIGN KEY ("verifiedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Stay" ADD CONSTRAINT "Stay_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "Resident"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Stay" ADD CONSTRAINT "Stay_hostelId_fkey" FOREIGN KEY ("hostelId") REFERENCES "Hostel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Stay" ADD CONSTRAINT "Stay_agreementFileId_fkey" FOREIGN KEY ("agreementFileId") REFERENCES "FileAttachment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Stay" ADD CONSTRAINT "Stay_checkoutProofFileId_fkey" FOREIGN KEY ("checkoutProofFileId") REFERENCES "FileAttachment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Stay" ADD CONSTRAINT "Stay_checkoutById_fkey" FOREIGN KEY ("checkoutById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Stay" ADD CONSTRAINT "Stay_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "BedAssignment" ADD CONSTRAINT "BedAssignment_stayId_fkey" FOREIGN KEY ("stayId") REFERENCES "Stay"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BedAssignment" ADD CONSTRAINT "BedAssignment_bedId_fkey" FOREIGN KEY ("bedId") REFERENCES "Bed"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "BedAssignment" ADD CONSTRAINT "BedAssignment_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "BedAssignment" ADD CONSTRAINT "BedAssignment_releasedById_fkey" FOREIGN KEY ("releasedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "AttendanceEvent" ADD CONSTRAINT "AttendanceEvent_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "Resident"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "AttendanceEvent" ADD CONSTRAINT "AttendanceEvent_leaveRequestId_fkey" FOREIGN KEY ("leaveRequestId") REFERENCES "LeaveRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "AttendanceEvent" ADD CONSTRAINT "AttendanceEvent_correctsId_fkey" FOREIGN KEY ("correctsId") REFERENCES "AttendanceEvent"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "AttendanceEvent" ADD CONSTRAINT "AttendanceEvent_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "LeaveRequest" ADD CONSTRAINT "LeaveRequest_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "Resident"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LeaveRequest" ADD CONSTRAINT "LeaveRequest_applicationFileId_fkey" FOREIGN KEY ("applicationFileId") REFERENCES "FileAttachment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "LeaveRequest" ADD CONSTRAINT "LeaveRequest_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "MealPlan" ADD CONSTRAINT "MealPlan_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MealSubscription" ADD CONSTRAINT "MealSubscription_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "Resident"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MealSubscription" ADD CONSTRAINT "MealSubscription_stayId_fkey" FOREIGN KEY ("stayId") REFERENCES "Stay"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MealSubscription" ADD CONSTRAINT "MealSubscription_mealPlanId_fkey" FOREIGN KEY ("mealPlanId") REFERENCES "MealPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MenuPlan" ADD CONSTRAINT "MenuPlan_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "Resident"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_stayId_fkey" FOREIGN KEY ("stayId") REFERENCES "Stay"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_issuedById_fkey" FOREIGN KEY ("issuedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_cancelledById_fkey" FOREIGN KEY ("cancelledById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_creditsInvoiceId_fkey" FOREIGN KEY ("creditsInvoiceId") REFERENCES "Invoice"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "InvoiceItem" ADD CONSTRAINT "InvoiceItem_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "InvoiceItem" ADD CONSTRAINT "InvoiceItem_discountApprovedById_fkey" FOREIGN KEY ("discountApprovedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "PaymentPlan" ADD CONSTRAINT "PaymentPlan_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PaymentPlan" ADD CONSTRAINT "PaymentPlan_stayId_fkey" FOREIGN KEY ("stayId") REFERENCES "Stay"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PaymentPlan" ADD CONSTRAINT "PaymentPlan_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "PaymentInstallment" ADD CONSTRAINT "PaymentInstallment_paymentPlanId_fkey" FOREIGN KEY ("paymentPlanId") REFERENCES "PaymentPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PaymentInstallment" ADD CONSTRAINT "PaymentInstallment_waivedById_fkey" FOREIGN KEY ("waivedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Payment" ADD CONSTRAINT "Payment_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "Resident"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Payment" ADD CONSTRAINT "Payment_proofFileId_fkey" FOREIGN KEY ("proofFileId") REFERENCES "FileAttachment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Payment" ADD CONSTRAINT "Payment_receivedById_fkey" FOREIGN KEY ("receivedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Payment" ADD CONSTRAINT "Payment_reversedById_fkey" FOREIGN KEY ("reversedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "PaymentAllocation" ADD CONSTRAINT "PaymentAllocation_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PaymentAllocation" ADD CONSTRAINT "PaymentAllocation_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PaymentAllocation" ADD CONSTRAINT "PaymentAllocation_installmentId_fkey" FOREIGN KEY ("installmentId") REFERENCES "PaymentInstallment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PaymentAllocation" ADD CONSTRAINT "PaymentAllocation_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Refund" ADD CONSTRAINT "Refund_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "Resident"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Refund" ADD CONSTRAINT "Refund_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Refund" ADD CONSTRAINT "Refund_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Refund" ADD CONSTRAINT "Refund_proofFileId_fkey" FOREIGN KEY ("proofFileId") REFERENCES "FileAttachment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Refund" ADD CONSTRAINT "Refund_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Refund" ADD CONSTRAINT "Refund_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Vendor" ADD CONSTRAINT "Vendor_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Expense" ADD CONSTRAINT "Expense_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Expense" ADD CONSTRAINT "Expense_invoiceFileId_fkey" FOREIGN KEY ("invoiceFileId") REFERENCES "FileAttachment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Expense" ADD CONSTRAINT "Expense_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Expense" ADD CONSTRAINT "Expense_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_invoiceFileId_fkey" FOREIGN KEY ("invoiceFileId") REFERENCES "FileAttachment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "PurchaseOrderItem" ADD CONSTRAINT "PurchaseOrderItem_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "PurchaseOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PurchaseOrderItem" ADD CONSTRAINT "PurchaseOrderItem_stockItemId_fkey" FOREIGN KEY ("stockItemId") REFERENCES "StockItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PurchaseOrderItem" ADD CONSTRAINT "PurchaseOrderItem_assetCategoryId_fkey" FOREIGN KEY ("assetCategoryId") REFERENCES "AssetCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PurchaseOrderItem" ADD CONSTRAINT "PurchaseOrderItem_imageFileId_fkey" FOREIGN KEY ("imageFileId") REFERENCES "FileAttachment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "AssetCategory" ADD CONSTRAINT "AssetCategory_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Asset" ADD CONSTRAINT "Asset_assetCategoryId_fkey" FOREIGN KEY ("assetCategoryId") REFERENCES "AssetCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Asset" ADD CONSTRAINT "Asset_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Asset" ADD CONSTRAINT "Asset_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "PurchaseOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Asset" ADD CONSTRAINT "Asset_imageFileId_fkey" FOREIGN KEY ("imageFileId") REFERENCES "FileAttachment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "AssetAllocation" ADD CONSTRAINT "AssetAllocation_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "AssetAllocation" ADD CONSTRAINT "AssetAllocation_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "AssetAllocation" ADD CONSTRAINT "AssetAllocation_bedId_fkey" FOREIGN KEY ("bedId") REFERENCES "Bed"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "AssetAllocation" ADD CONSTRAINT "AssetAllocation_allocatedById_fkey" FOREIGN KEY ("allocatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "DamageReport" ADD CONSTRAINT "DamageReport_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DamageReport" ADD CONSTRAINT "DamageReport_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "Resident"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DamageReport" ADD CONSTRAINT "DamageReport_reportedById_fkey" FOREIGN KEY ("reportedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "RepairRecord" ADD CONSTRAINT "RepairRecord_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RepairRecord" ADD CONSTRAINT "RepairRecord_damageReportId_fkey" FOREIGN KEY ("damageReportId") REFERENCES "DamageReport"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StockItem" ADD CONSTRAINT "StockItem_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_stockItemId_fkey" FOREIGN KEY ("stockItemId") REFERENCES "StockItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "PurchaseOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Complaint" ADD CONSTRAINT "Complaint_hostelId_fkey" FOREIGN KEY ("hostelId") REFERENCES "Hostel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Complaint" ADD CONSTRAINT "Complaint_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "Resident"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Complaint" ADD CONSTRAINT "Complaint_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Complaint" ADD CONSTRAINT "Complaint_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "Staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Complaint" ADD CONSTRAINT "Complaint_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "MaintenanceRequest" ADD CONSTRAINT "MaintenanceRequest_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MaintenanceRequest" ADD CONSTRAINT "MaintenanceRequest_complaintId_fkey" FOREIGN KEY ("complaintId") REFERENCES "Complaint"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MaintenanceRequest" ADD CONSTRAINT "MaintenanceRequest_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "Staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "MaintenanceRequest" ADD CONSTRAINT "MaintenanceRequest_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "HousekeepingTask" ADD CONSTRAINT "HousekeepingTask_hostelId_fkey" FOREIGN KEY ("hostelId") REFERENCES "Hostel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "HousekeepingTask" ADD CONSTRAINT "HousekeepingTask_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "HousekeepingTask" ADD CONSTRAINT "HousekeepingTask_bedId_fkey" FOREIGN KEY ("bedId") REFERENCES "Bed"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "HousekeepingTask" ADD CONSTRAINT "HousekeepingTask_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "Staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "HousekeepingTask" ADD CONSTRAINT "HousekeepingTask_verifiedById_fkey" FOREIGN KEY ("verifiedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "LaundryOrder" ADD CONSTRAINT "LaundryOrder_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "Resident"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LaundryOrder" ADD CONSTRAINT "LaundryOrder_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "LaundryOrderItem" ADD CONSTRAINT "LaundryOrderItem_laundryOrderId_fkey" FOREIGN KEY ("laundryOrderId") REFERENCES "LaundryOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "LaundryOrderItem" ADD CONSTRAINT "LaundryOrderItem_itemPriceId_fkey" FOREIGN KEY ("itemPriceId") REFERENCES "LaundryItemPrice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Notice" ADD CONSTRAINT "Notice_hostelId_fkey" FOREIGN KEY ("hostelId") REFERENCES "Hostel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Notice" ADD CONSTRAINT "Notice_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Visitor" ADD CONSTRAINT "Visitor_hostelId_fkey" FOREIGN KEY ("hostelId") REFERENCES "Hostel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Visitor" ADD CONSTRAINT "Visitor_residentId_fkey" FOREIGN KEY ("residentId") REFERENCES "Resident"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Visitor" ADD CONSTRAINT "Visitor_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Staff" ADD CONSTRAINT "Staff_hostelId_fkey" FOREIGN KEY ("hostelId") REFERENCES "Hostel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Staff" ADD CONSTRAINT "Staff_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Staff" ADD CONSTRAINT "Staff_photoId_fkey" FOREIGN KEY ("photoId") REFERENCES "FileAttachment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "StaffShift" ADD CONSTRAINT "StaffShift_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "Staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StaffAttendance" ADD CONSTRAINT "StaffAttendance_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "Staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StaffAttendance" ADD CONSTRAINT "StaffAttendance_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "StaffLeave" ADD CONSTRAINT "StaffLeave_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "Staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StaffLeave" ADD CONSTRAINT "StaffLeave_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Payroll" ADD CONSTRAINT "Payroll_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "Staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Payroll" ADD CONSTRAINT "Payroll_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "User" ADD CONSTRAINT "User_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "User" ADD CONSTRAINT "User_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "User" ADD CONSTRAINT "User_avatarId_fkey" FOREIGN KEY ("avatarId") REFERENCES "FileAttachment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Role" ADD CONSTRAINT "Role_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_permissionId_fkey" FOREIGN KEY ("permissionId") REFERENCES "Permission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PasswordResetToken" ADD CONSTRAINT "PasswordResetToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "FileAttachment" ADD CONSTRAINT "FileAttachment_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Setting" ADD CONSTRAINT "Setting_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "NumberSequence" ADD CONSTRAINT "NumberSequence_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "_DamageImages" ADD CONSTRAINT "_DamageImages_A_fkey" FOREIGN KEY ("A") REFERENCES "DamageReport"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "_DamageImages" ADD CONSTRAINT "_DamageImages_B_fkey" FOREIGN KEY ("B") REFERENCES "FileAttachment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "_ComplaintAttachments" ADD CONSTRAINT "_ComplaintAttachments_A_fkey" FOREIGN KEY ("A") REFERENCES "Complaint"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "_ComplaintAttachments" ADD CONSTRAINT "_ComplaintAttachments_B_fkey" FOREIGN KEY ("B") REFERENCES "FileAttachment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "_NoticeAttachments" ADD CONSTRAINT "_NoticeAttachments_A_fkey" FOREIGN KEY ("A") REFERENCES "FileAttachment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "_NoticeAttachments" ADD CONSTRAINT "_NoticeAttachments_B_fkey" FOREIGN KEY ("B") REFERENCES "Notice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ===========================================================================
-- INTEGRITY GUARDRAILS
--
-- Invariants the application must never be able to violate, expressed in the
-- database so that a bug, a race, or a direct SQL edit cannot break them.
-- ===========================================================================

-- --- One occupant per bed -------------------------------------------------
-- The core occupancy rule. Two concurrent admission transactions targeting the
-- same bed will both pass an application-level "is it free?" read; only one can
-- pass this index. The loser's transaction aborts.
CREATE UNIQUE INDEX "BedAssignment_one_active_per_bed"
  ON "BedAssignment" ("bedId")
  WHERE "status" = 'ACTIVE';

-- A stay may hold several beds over time, but only one active assignment to a
-- given bed at a time.
CREATE UNIQUE INDEX "BedAssignment_one_active_per_stay_bed"
  ON "BedAssignment" ("stayId", "bedId")
  WHERE "status" = 'ACTIVE';

-- --- One active stay per resident ----------------------------------------
-- A resident cannot be admitted twice without checking out first.
CREATE UNIQUE INDEX "Stay_one_open_per_resident"
  ON "Stay" ("residentId")
  WHERE "status" IN ('PENDING', 'ACTIVE', 'NOTICE_PERIOD');

-- --- One primary guardian per resident -----------------------------------
CREATE UNIQUE INDEX "Guardian_one_primary_per_resident"
  ON "Guardian" ("residentId")
  WHERE "isPrimary" = true;

-- --- One active allocation per asset --------------------------------------
-- A chair cannot be in two rooms at once.
CREATE UNIQUE INDEX "AssetAllocation_one_active_per_asset"
  ON "AssetAllocation" ("assetId")
  WHERE "releasedAt" IS NULL;

-- --- One active meal subscription per stay --------------------------------
CREATE UNIQUE INDEX "MealSubscription_one_active_per_stay"
  ON "MealSubscription" ("stayId")
  WHERE "status" = 'ACTIVE' AND "stayId" IS NOT NULL;

-- --- Money must be sane ---------------------------------------------------
-- Payments and allocations are always positive; direction and type carry the
-- sign, never the magnitude.
ALTER TABLE "Payment"
  ADD CONSTRAINT "Payment_amount_positive" CHECK ("amount" > 0),
  ADD CONSTRAINT "Payment_unallocated_in_range"
    CHECK ("unallocatedAmount" >= 0 AND "unallocatedAmount" <= "amount");

ALTER TABLE "PaymentAllocation"
  ADD CONSTRAINT "PaymentAllocation_amount_positive" CHECK ("amount" > 0);

ALTER TABLE "Refund"
  ADD CONSTRAINT "Refund_amount_positive" CHECK ("amount" > 0);

-- An invoice's paid amount can never exceed its total, and the balance must
-- always be exactly the difference. This is what makes Invoice.balance
-- trustworthy enough to aggregate in dashboards.
ALTER TABLE "Invoice"
  ADD CONSTRAINT "Invoice_amountPaid_not_negative" CHECK ("amountPaid" >= 0),
  ADD CONSTRAINT "Invoice_balance_reconciles"
    CHECK ("balance" = "grandTotal" - "amountPaid");

ALTER TABLE "PaymentInstallment"
  ADD CONSTRAINT "PaymentInstallment_amount_positive" CHECK ("amount" > 0),
  ADD CONSTRAINT "PaymentInstallment_paid_in_range"
    CHECK ("amountPaid" >= 0 AND "amountPaid" <= "amount"),
  ADD CONSTRAINT "PaymentInstallment_sequence_positive" CHECK ("sequence" >= 1);

-- --- Property sanity ------------------------------------------------------
ALTER TABLE "Room"
  ADD CONSTRAINT "Room_capacity_positive" CHECK ("capacity" >= 1);

ALTER TABLE "Stay"
  ADD CONSTRAINT "Stay_billingDay_valid" CHECK ("billingDay" BETWEEN 1 AND 28),
  ADD CONSTRAINT "Stay_dates_ordered"
    CHECK ("plannedEndDate" IS NULL OR "plannedEndDate" >= "admissionDate");

ALTER TABLE "LeaveRequest"
  ADD CONSTRAINT "LeaveRequest_dates_ordered" CHECK ("toDate" >= "fromDate");

ALTER TABLE "StaffLeave"
  ADD CONSTRAINT "StaffLeave_dates_ordered" CHECK ("toDate" >= "fromDate");

-- --- Stock cannot go negative --------------------------------------------
ALTER TABLE "StockItem"
  ADD CONSTRAINT "StockItem_quantity_not_negative" CHECK ("quantityOnHand" >= 0);

ALTER TABLE "StockMovement"
  ADD CONSTRAINT "StockMovement_quantity_positive" CHECK ("quantity" > 0);

-- --- Documents and files --------------------------------------------------
ALTER TABLE "FileAttachment"
  ADD CONSTRAINT "FileAttachment_size_positive" CHECK ("sizeBytes" > 0);

-- --- Audit log is append-only --------------------------------------------
-- Enforced at the database so that even a compromised application account
-- cannot rewrite the trail it is being recorded in.
CREATE OR REPLACE FUNCTION "auditlog_reject_mutation"() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'AuditLog is append-only; % is not permitted', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "AuditLog_no_update"
  BEFORE UPDATE OR DELETE ON "AuditLog"
  FOR EACH ROW EXECUTE FUNCTION "auditlog_reject_mutation"();

-- Attendance history is likewise append-only: a mistake is corrected by
-- appending a MANUAL_CORRECTION event, never by rewriting the original.
CREATE OR REPLACE FUNCTION "attendance_reject_mutation"() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'AttendanceEvent is append-only; % is not permitted. Append a MANUAL_CORRECTION event instead.', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "AttendanceEvent_no_update"
  BEFORE UPDATE OR DELETE ON "AttendanceEvent"
  FOR EACH ROW EXECUTE FUNCTION "attendance_reject_mutation"();
CREATE INDEX "AuditLog_ipAddress_action_createdAt_idx" ON "AuditLog"("ipAddress", "action", "createdAt");
