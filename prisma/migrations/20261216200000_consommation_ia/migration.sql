-- CreateEnum
CREATE TYPE "EtapeIA" AS ENUM ('EXTRACTION', 'COMPARAISON');

-- CreateTable
CREATE TABLE "ConsommationIA" (
    "id" TEXT NOT NULL,
    "agenceId" TEXT NOT NULL,
    "dossierId" TEXT,
    "analyseLe" TIMESTAMP(3) NOT NULL,
    "etape" "EtapeIA" NOT NULL,
    "modele" TEXT NOT NULL,
    "jetonsEntree" INTEGER NOT NULL,
    "jetonsSortie" INTEGER NOT NULL,
    "cacheLecture" INTEGER NOT NULL DEFAULT 0,
    "cacheEcriture" INTEGER NOT NULL DEFAULT 0,
    "coutMicroUsd" INTEGER NOT NULL,
    "dureeMs" INTEGER NOT NULL,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConsommationIA_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ConsommationIA_agenceId_creeLe_idx" ON "ConsommationIA"("agenceId", "creeLe");

-- CreateIndex
CREATE INDEX "ConsommationIA_dossierId_idx" ON "ConsommationIA"("dossierId");

-- AddForeignKey
ALTER TABLE "ConsommationIA" ADD CONSTRAINT "ConsommationIA_agenceId_fkey" FOREIGN KEY ("agenceId") REFERENCES "Agence"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsommationIA" ADD CONSTRAINT "ConsommationIA_dossierId_fkey" FOREIGN KEY ("dossierId") REFERENCES "Dossier"("id") ON DELETE SET NULL ON UPDATE CASCADE;

