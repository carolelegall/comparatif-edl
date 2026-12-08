-- Les codes OTP existants (éphémères) sont purgés : la colonne est obligatoire.
DELETE FROM "CodeOtp";

ALTER TABLE "CodeOtp" ADD COLUMN "jetonEtapeHash" TEXT NOT NULL;

CREATE UNIQUE INDEX "CodeOtp_jetonEtapeHash_key" ON "CodeOtp"("jetonEtapeHash");
