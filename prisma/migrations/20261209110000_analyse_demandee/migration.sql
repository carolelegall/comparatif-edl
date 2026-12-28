-- AlterTable
ALTER TABLE "Dossier" ADD COLUMN "analyseDemandeeLe" TIMESTAMP(3);

-- Dossiers déjà en attente : la demande date de leur création (sinon ils ne seraient jamais relançables).
UPDATE "Dossier" SET "analyseDemandeeLe" = "creeLe" WHERE "analyse" = 'EN_ATTENTE' AND "analyseDemandeeLe" IS NULL;
