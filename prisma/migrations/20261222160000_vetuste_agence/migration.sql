-- Grille de vétusté par agence (même principe que les prix d'agence).
CREATE TABLE "VetusteAgence" (
    "id" TEXT NOT NULL,
    "agenceId" TEXT NOT NULL,
    "categorieId" TEXT NOT NULL,
    "dureeVieAns" INTEGER,
    "franchiseAns" DOUBLE PRECISION,
    "tauxAnnuel" DOUBLE PRECISION,
    "partResiduelle" DOUBLE PRECISION,
    "propositionValeurs" JSONB,
    "propositionLe" TIMESTAMP(3),
    "majLe" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "VetusteAgence_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "VetusteAgence_agenceId_categorieId_key" ON "VetusteAgence"("agenceId", "categorieId");
ALTER TABLE "VetusteAgence" ADD CONSTRAINT "VetusteAgence_agenceId_fkey" FOREIGN KEY ("agenceId") REFERENCES "Agence"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "VetusteAgence" ADD CONSTRAINT "VetusteAgence_categorieId_fkey" FOREIGN KEY ("categorieId") REFERENCES "CategorieVetuste"("id") ON DELETE CASCADE ON UPDATE CASCADE;
