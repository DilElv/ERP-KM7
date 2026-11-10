-- Additive: track when a shift was last changed so employees can see recent
-- schedule updates. Existing rows are backfilled from createdAt.
ALTER TABLE "employee_shifts" ADD COLUMN "updatedAt" TIMESTAMP(3);
UPDATE "employee_shifts" SET "updatedAt" = "createdAt" WHERE "updatedAt" IS NULL;
ALTER TABLE "employee_shifts" ALTER COLUMN "updatedAt" SET NOT NULL;
