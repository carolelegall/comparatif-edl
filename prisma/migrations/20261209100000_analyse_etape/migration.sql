-- CreateEnum
CREATE TYPE "EtapeAnalyse" AS ENUM ('LECTURE_ENTREE', 'LECTURE_SORTIE', 'COMPARAISON');

-- AlterTable
ALTER TABLE "Dossier" ADD COLUMN "analyseEtape" "EtapeAnalyse";
