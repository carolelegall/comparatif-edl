-- CreateTable
CREATE TABLE "JetonImpression" (
    "id" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "agenceId" TEXT NOT NULL,
    "dossierId" TEXT NOT NULL,
    "expireLe" TIMESTAMP(3) NOT NULL,
    "utiliseLe" TIMESTAMP(3),

    CONSTRAINT "JetonImpression_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "JetonImpression_hash_key" ON "JetonImpression"("hash");

-- CreateIndex
CREATE INDEX "JetonImpression_expireLe_idx" ON "JetonImpression"("expireLe");

-- AddForeignKey
ALTER TABLE "JetonImpression" ADD CONSTRAINT "JetonImpression_dossierId_fkey" FOREIGN KEY ("dossierId") REFERENCES "Dossier"("id") ON DELETE CASCADE ON UPDATE CASCADE;
