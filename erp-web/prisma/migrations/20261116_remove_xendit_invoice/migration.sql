-- Pembayaran kini diverifikasi manual dari bukti DP/transfer.
-- Kolom invoice gateway tidak lagi dipakai.
ALTER TABLE "payments" DROP COLUMN IF EXISTS "xenditInvoiceId";
