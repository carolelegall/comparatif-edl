-- Identité de l'agence affichée sur les documents (colonnes facultatives).
ALTER TABLE "Agence"
  ADD COLUMN "logoCle" TEXT,
  ADD COLUMN "logoMime" TEXT,
  ADD COLUMN "nomCommercial" TEXT,
  ADD COLUMN "raisonSociale" TEXT,
  ADD COLUMN "formeJuridique" TEXT,
  ADD COLUMN "capital" TEXT,
  ADD COLUMN "adresse" TEXT,
  ADD COLUMN "telephone" TEXT,
  ADD COLUMN "emailContact" TEXT,
  ADD COLUMN "rcsVille" TEXT,
  ADD COLUMN "rcsNumero" TEXT,
  ADD COLUMN "siren" TEXT,
  ADD COLUMN "mentions" TEXT;
