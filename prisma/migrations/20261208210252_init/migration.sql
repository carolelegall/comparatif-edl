-- CreateEnum
CREATE TYPE "Etat" AS ENUM ('NF', 'BE', 'EU', 'ME', 'NC');

-- CreateEnum
CREATE TYPE "TypeVetuste" AS ENUM ('LINEAIRE', 'SANS_VETUSTE');

-- CreateEnum
CREATE TYPE "Statut" AS ENUM ('A_TRAITER', 'EN_COURS', 'VALIDE');

-- CreateEnum
CREATE TYPE "Analyse" AS ENUM ('EN_ATTENTE', 'EN_COURS', 'TERMINEE', 'ECHEC');

-- CreateEnum
CREATE TYPE "TypeDocument" AS ENUM ('ENTREE', 'SORTIE', 'DEVIS');

-- CreateEnum
CREATE TYPE "SourcePhoto" AS ENUM ('EXTRAITE', 'IMPORTEE');

-- CreateEnum
CREATE TYPE "OrigineLigne" AS ENUM ('BIBLIOTHEQUE', 'ESTIME_IA', 'MODIFIE', 'SUR_DEVIS');

-- CreateTable
CREATE TABLE "Agence" (
    "id" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "motDePasseHash" TEXT NOT NULL,
    "suspendue" BOOLEAN NOT NULL DEFAULT false,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Agence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "agenceId" TEXT NOT NULL,
    "jetonHash" TEXT NOT NULL,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expireLe" TIMESTAMP(3) NOT NULL,
    "ip" TEXT,
    "userAgent" TEXT,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CodeOtp" (
    "id" TEXT NOT NULL,
    "agenceId" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "expireLe" TIMESTAMP(3) NOT NULL,
    "tentatives" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "CodeOtp_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CategorieVetuste" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "libelle" TEXT NOT NULL,
    "type" "TypeVetuste" NOT NULL,
    "dureeVieAns" INTEGER,

    CONSTRAINT "CategorieVetuste_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Poste" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "libelle" TEXT NOT NULL,
    "domaine" TEXT NOT NULL,
    "unite" TEXT NOT NULL,
    "prixCentimes" INTEGER NOT NULL,
    "surDevisParDefaut" BOOLEAN NOT NULL,
    "aValider" BOOLEAN NOT NULL DEFAULT true,
    "categorieId" TEXT NOT NULL,
    "majLe" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Poste_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Dossier" (
    "id" TEXT NOT NULL,
    "agenceId" TEXT NOT NULL,
    "statut" "Statut" NOT NULL DEFAULT 'A_TRAITER',
    "analyse" "Analyse" NOT NULL DEFAULT 'EN_ATTENTE',
    "erreurAnalyse" TEXT,
    "avertissements" JSONB NOT NULL DEFAULT '[]',
    "adresseLogement" TEXT,
    "locataireNom" TEXT,
    "nouvelleAdresse" TEXT,
    "dateEntree" TIMESTAMP(3),
    "dateSortie" TIMESTAMP(3),
    "depotCentimes" INTEGER,
    "champsAVerifier" JSONB NOT NULL DEFAULT '[]',
    "resultatIA" JSONB,
    "analyseTermineeLe" TIMESTAMP(3),
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "majLe" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Dossier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Document" (
    "id" TEXT NOT NULL,
    "dossierId" TEXT NOT NULL,
    "type" "TypeDocument" NOT NULL,
    "nomFichier" TEXT NOT NULL,
    "cle" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "taille" INTEGER NOT NULL,

    CONSTRAINT "Document_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Photo" (
    "id" TEXT NOT NULL,
    "dossierId" TEXT NOT NULL,
    "documentId" TEXT,
    "cle" TEXT NOT NULL,
    "page" INTEGER,
    "source" "SourcePhoto" NOT NULL,
    "refIA" TEXT,

    CONSTRAINT "Photo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Ligne" (
    "id" TEXT NOT NULL,
    "dossierId" TEXT NOT NULL,
    "piece" TEXT NOT NULL,
    "ordrePiece" INTEGER NOT NULL,
    "ordre" INTEGER NOT NULL,
    "element" TEXT NOT NULL,
    "etatEntree" "Etat" NOT NULL,
    "obsEntree" TEXT,
    "etatSortie" "Etat" NOT NULL,
    "obsSortie" TEXT,
    "travaux" TEXT NOT NULL,
    "domaine" TEXT NOT NULL,
    "categorieId" TEXT NOT NULL,
    "pctLocataire" DOUBLE PRECISION,
    "pctModifie" BOOLEAN NOT NULL DEFAULT false,
    "quantite" DOUBLE PRECISION NOT NULL,
    "unite" TEXT NOT NULL,
    "prixUnitaireCentimes" INTEGER,
    "surDevis" BOOLEAN NOT NULL DEFAULT false,
    "montantDevisCentimes" INTEGER,
    "devisDocumentId" TEXT,
    "origine" "OrigineLigne" NOT NULL,
    "posteId" TEXT,
    "aVerifier" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Ligne_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LignePhoto" (
    "ligneId" TEXT NOT NULL,
    "photoId" TEXT NOT NULL,

    CONSTRAINT "LignePhoto_pkey" PRIMARY KEY ("ligneId","photoId")
);

-- CreateTable
CREATE TABLE "AutreRetenue" (
    "id" TEXT NOT NULL,
    "dossierId" TEXT NOT NULL,
    "libelle" TEXT NOT NULL,
    "montantCentimes" INTEGER NOT NULL,

    CONSTRAINT "AutreRetenue_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Agence_email_key" ON "Agence"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Session_jetonHash_key" ON "Session"("jetonHash");

-- CreateIndex
CREATE INDEX "Session_agenceId_idx" ON "Session"("agenceId");

-- CreateIndex
CREATE INDEX "CodeOtp_agenceId_idx" ON "CodeOtp"("agenceId");

-- CreateIndex
CREATE UNIQUE INDEX "CategorieVetuste_code_key" ON "CategorieVetuste"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Poste_code_key" ON "Poste"("code");

-- CreateIndex
CREATE INDEX "Dossier_agenceId_statut_idx" ON "Dossier"("agenceId", "statut");

-- CreateIndex
CREATE INDEX "Dossier_agenceId_creeLe_idx" ON "Dossier"("agenceId", "creeLe");

-- CreateIndex
CREATE INDEX "Ligne_dossierId_idx" ON "Ligne"("dossierId");

-- CreateIndex
CREATE INDEX "AutreRetenue_dossierId_idx" ON "AutreRetenue"("dossierId");

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_agenceId_fkey" FOREIGN KEY ("agenceId") REFERENCES "Agence"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CodeOtp" ADD CONSTRAINT "CodeOtp_agenceId_fkey" FOREIGN KEY ("agenceId") REFERENCES "Agence"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Poste" ADD CONSTRAINT "Poste_categorieId_fkey" FOREIGN KEY ("categorieId") REFERENCES "CategorieVetuste"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Dossier" ADD CONSTRAINT "Dossier_agenceId_fkey" FOREIGN KEY ("agenceId") REFERENCES "Agence"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_dossierId_fkey" FOREIGN KEY ("dossierId") REFERENCES "Dossier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Photo" ADD CONSTRAINT "Photo_dossierId_fkey" FOREIGN KEY ("dossierId") REFERENCES "Dossier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Photo" ADD CONSTRAINT "Photo_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ligne" ADD CONSTRAINT "Ligne_dossierId_fkey" FOREIGN KEY ("dossierId") REFERENCES "Dossier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ligne" ADD CONSTRAINT "Ligne_categorieId_fkey" FOREIGN KEY ("categorieId") REFERENCES "CategorieVetuste"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ligne" ADD CONSTRAINT "Ligne_devisDocumentId_fkey" FOREIGN KEY ("devisDocumentId") REFERENCES "Document"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ligne" ADD CONSTRAINT "Ligne_posteId_fkey" FOREIGN KEY ("posteId") REFERENCES "Poste"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LignePhoto" ADD CONSTRAINT "LignePhoto_ligneId_fkey" FOREIGN KEY ("ligneId") REFERENCES "Ligne"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LignePhoto" ADD CONSTRAINT "LignePhoto_photoId_fkey" FOREIGN KEY ("photoId") REFERENCES "Photo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutreRetenue" ADD CONSTRAINT "AutreRetenue_dossierId_fkey" FOREIGN KEY ("dossierId") REFERENCES "Dossier"("id") ON DELETE CASCADE ON UPDATE CASCADE;
