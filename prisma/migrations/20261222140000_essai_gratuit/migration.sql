-- Essai gratuit : les nouveaux comptes ont un nombre limité d'analyses. Les comptes existants n'en ont pas.
ALTER TABLE "Agence" ADD COLUMN "essai" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Agence" ADD COLUMN "analysesReussies" INTEGER NOT NULL DEFAULT 0;
UPDATE "Agence" SET "essai" = false;
