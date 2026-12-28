-- TVA par poste (0, 10 ou 20 %). Les prix restent enregistrés TTC.
ALTER TABLE "Poste" ADD COLUMN "tauxTva" INTEGER NOT NULL DEFAULT 10;
ALTER TABLE "PrixAgence" ADD COLUMN "tauxTva" INTEGER;
UPDATE "Poste" SET "tauxTva" = 20 WHERE "code" = 'MENAGE_A_L_HEURE';

-- Le ménage à l'heure (TVA 20 %) et le forfait de déplacement (TVA 10 %) étaient saisis HT : passage en TTC.
UPDATE "Poste" SET "prixCentimes" = ROUND("prixCentimes" * 1.2) WHERE "code" = 'MENAGE_A_L_HEURE';
UPDATE "Poste" SET "prixCentimes" = ROUND("prixCentimes" * 1.1) WHERE "code" = 'FORFAIT_PRISE_EN_CHARGE_ET_DEPLACEMENT';
UPDATE "PrixAgence" a SET
  "prixCentimes" = CASE WHEN a."prixCentimes" IS NULL THEN NULL ELSE ROUND(a."prixCentimes" * 1.2) END,
  "propositionPrix" = CASE WHEN a."propositionPrix" IS NULL THEN NULL ELSE ROUND(a."propositionPrix" * 1.2) END
FROM "Poste" p WHERE p."id" = a."posteId" AND p."code" = 'MENAGE_A_L_HEURE';
UPDATE "PrixAgence" a SET
  "prixCentimes" = CASE WHEN a."prixCentimes" IS NULL THEN NULL ELSE ROUND(a."prixCentimes" * 1.1) END,
  "propositionPrix" = CASE WHEN a."propositionPrix" IS NULL THEN NULL ELSE ROUND(a."propositionPrix" * 1.1) END
FROM "Poste" p WHERE p."id" = a."posteId" AND p."code" = 'FORFAIT_PRISE_EN_CHARGE_ET_DEPLACEMENT';
