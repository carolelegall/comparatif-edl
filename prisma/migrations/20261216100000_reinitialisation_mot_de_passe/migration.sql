CREATE TABLE "JetonReinitialisation" (
    "id" TEXT NOT NULL,
    "agenceId" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "expireLe" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "JetonReinitialisation_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "JetonReinitialisation_hash_key" ON "JetonReinitialisation"("hash");
CREATE INDEX "JetonReinitialisation_agenceId_idx" ON "JetonReinitialisation"("agenceId");
ALTER TABLE "JetonReinitialisation" ADD CONSTRAINT "JetonReinitialisation_agenceId_fkey" FOREIGN KEY ("agenceId") REFERENCES "Agence"("id") ON DELETE CASCADE ON UPDATE CASCADE;
