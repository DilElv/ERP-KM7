ALTER TABLE "external_revenues" ADD COLUMN "reportKey" TEXT;
CREATE UNIQUE INDEX "external_revenues_reportKey_key" ON "external_revenues"("reportKey");
ALTER TABLE "expenses" ADD COLUMN "reportKey" TEXT;
CREATE UNIQUE INDEX "expenses_reportKey_key" ON "expenses"("reportKey");
