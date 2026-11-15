-- Additive: bukti screenshot perubahan shift + penanda sengketa jadwal.
-- Tidak mengubah jadwal resmi, payroll, atau rumus penggajian.
-- Jalankan manual di produksi setelah backup & restore-check (lihat RUNBOOK_OWNER.md).

ALTER TABLE "attendance" ADD COLUMN "scheduleDispute" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "shift_change_evidence" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
  "employeeId" TEXT NOT NULL,
  "attendanceId" TEXT,
  "attendanceDate" DATE NOT NULL,
  "reason" TEXT NOT NULL,
  "screenshotUrl" TEXT NOT NULL,
  "ocrStatus" TEXT NOT NULL DEFAULT 'PENDING',
  "ocrModel" TEXT,
  "ocrError" TEXT,
  "ocrRaw" JSONB,
  "detectedName" TEXT,
  "detectedDivision" TEXT,
  "detectedDate" TEXT,
  "dateText" TEXT,
  "messageTime" TEXT,
  "newStartTime" TEXT,
  "newEndTime" TEXT,
  "existingShiftCode" TEXT,
  "isOff" BOOLEAN NOT NULL DEFAULT false,
  "initialStartTime" TEXT,
  "initialEndTime" TEXT,
  "initialShiftCode" TEXT,
  "evidenceStatus" TEXT NOT NULL DEFAULT 'UNAUTHENTICATED_SCREENSHOT',
  "reviewStatus" TEXT NOT NULL DEFAULT 'PENDING',
  "reviewedById" TEXT,
  "reviewedByName" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "reviewNote" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "shift_change_evidence_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "shift_change_evidence_attendanceId_key" ON "shift_change_evidence"("attendanceId");
CREATE INDEX "shift_change_evidence_employeeId_attendanceDate_idx" ON "shift_change_evidence"("employeeId", "attendanceDate");
CREATE INDEX "shift_change_evidence_reviewStatus_createdAt_idx" ON "shift_change_evidence"("reviewStatus", "createdAt");

ALTER TABLE "shift_change_evidence" ADD CONSTRAINT "shift_change_evidence_employeeId_fkey"
  FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "shift_change_evidence" ADD CONSTRAINT "shift_change_evidence_attendanceId_fkey"
  FOREIGN KEY ("attendanceId") REFERENCES "attendance"("id") ON DELETE SET NULL ON UPDATE CASCADE;
