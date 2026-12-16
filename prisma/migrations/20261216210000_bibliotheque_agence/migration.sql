-- AlterTable
ALTER TABLE "Agence" ADD COLUMN     "administrateur" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "CategorieVetuste" ADD COLUMN     "modifie" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Poste" ADD COLUMN     "agenceId" TEXT,
ADD COLUMN     "modifie" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "PrixAgence" (
    "id" TEXT NOT NULL,
    "agenceId" TEXT NOT NULL,
    "posteId" TEXT NOT NULL,
    "prixCentimes" INTEGER,
    "surDevis" BOOLEAN,
    "majLe" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PrixAgence_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PrixAgence_agenceId_posteId_key" ON "PrixAgence"("agenceId", "posteId");

-- CreateIndex
CREATE INDEX "Poste_agenceId_idx" ON "Poste"("agenceId");

-- AddForeignKey
ALTER TABLE "Poste" ADD CONSTRAINT "Poste_agenceId_fkey" FOREIGN KEY ("agenceId") REFERENCES "Agence"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrixAgence" ADD CONSTRAINT "PrixAgence_agenceId_fkey" FOREIGN KEY ("agenceId") REFERENCES "Agence"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrixAgence" ADD CONSTRAINT "PrixAgence_posteId_fkey" FOREIGN KEY ("posteId") REFERENCES "Poste"("id") ON DELETE CASCADE ON UPDATE CASCADE;

