ALTER TABLE "CategorieVetuste" ADD COLUMN "franchiseAns" DOUBLE PRECISION;
ALTER TABLE "CategorieVetuste" ADD COLUMN "tauxAnnuel" DOUBLE PRECISION;
ALTER TABLE "CategorieVetuste" ADD COLUMN "partResiduelle" DOUBLE PRECISION;
ALTER TABLE "CategorieVetuste" ADD COLUMN "actif" BOOLEAN NOT NULL DEFAULT true;
