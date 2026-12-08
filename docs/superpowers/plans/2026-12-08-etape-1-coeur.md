# Comparatif EDL — Étape 1 (cœur) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Une application web où une agence se connecte de façon sécurisée, crée un dossier en glissant l'EDL d'entrée et l'EDL de sortie, obtient par IA un tableau d'imputations regroupé par pièce avec vétusté et prix, le modifie, voit le récapitulatif dépôt de garantie, et l'imprime / l'exporte en PDF.

**Architecture:** Next.js (App Router) en TypeScript, PostgreSQL via Prisma, une file de tâches Postgres (pg-boss) exécutée par un processus `worker` séparé pour l'analyse IA. Les calculs métier (vétusté, récapitulatif, statuts) sont des fonctions pures dans `src/domain/`, testées sans base. L'IA (API Claude) ne fait que lire et proposer ; prix et vétusté sont appliqués par le code.

**Tech Stack:** Node 22, Next.js 15, TypeScript strict, Tailwind CSS + shadcn/ui, Prisma + PostgreSQL 16, pg-boss, `@anthropic-ai/sdk` + zod, `@node-rs/argon2`, nodemailer (SMTP), `@aws-sdk/client-s3`, poppler-utils (`pdfimages`), sharp, Playwright (export PDF + e2e), Vitest, Docker Compose.

**Spec:** `docs/superpowers/specs/2026-12-08-comparatif-edl-design.md` (sections 1–3, 5 « anti-partage » partiel, 6.1–6.3 partie 1, 7, 8, 9, 10, 11 ; étape 1 de §12).

## Global Constraints

- Toute l'interface et tous les messages sont en français.
- Montants stockés en **centimes TTC** (entiers). Pourcentages en nombre à 2 décimales (0–100).
- Fuseau `Europe/Paris` pour l'affichage des dates.
- Chaque lecture/écriture de données métier est filtrée par `agenceId` ; un dossier d'une autre agence répond 404.
- Aucun envoi d'e-mail ou de document au locataire.
- Modèle IA : `claude-opus-5-5` (variable `IA_MODELE`, par défaut cette valeur), `output_config.effort` par défaut `"medium"` (variable `IA_EFFORT`).
- Clé API via `ANTHROPIC_API_KEY`. L'organisation Anthropic doit être configurée en rétention zéro (démarche à faire par l'administratrice ; Opus 5.5 y est éligible).
- Fichiers acceptés : PDF, JPEG, PNG ; 50 Mo max par fichier ; type vérifié sur les octets, pas l'extension.
- Hébergement de production en UE (choix précis à l'étape déploiement, Task 13).
- Échelle des états : `NF`, `BE`, `EU`, `ME`, `NC` (non constaté).
- Étape de test : pas d'inscription publique ni de paiement ; comptes créés par script.

## Review Focus

1. **EDL illisible ou analyse en échec** (scan flou, PDF protégé, refus du modèle, timeout) → le dossier affiche « Analyse impossible » avec un bouton « Relancer », jamais un tableau vide silencieux. Test : Task 8.
2. **Dates absentes ou incohérentes** (pas de date d'entrée, sortie avant entrée, documents inversés) → la durée est « à compléter », les % de vétusté ne sont pas calculés (affichés « — ») et la ligne est exclue du net jusqu'à saisie ; une sortie antérieure à l'entrée est signalée. Tests : Tasks 1, 7.
3. **Très gros EDL** (> 90 photos ou > 100 pages) → les photos sont plafonnées à 90 par document (les plus grandes gardées) avec un avertissement, sans plantage. Test : Task 5.
4. **Saisie à la française** (`12,50`, `1 234,5`, `12.5 €`) dans les cellules → acceptée ; saisie invalide → message, valeur inchangée. Test : Task 2.
5. **Dépôt de garantie non renseigné ou à 0, ligne « sur devis » sans montant** → le récapitulatif reste calculé, les lignes sans montant sont comptées et signalées « montant manquant ». Test : Task 2.

---

## File Structure

```
package.json, tsconfig.json, next.config.ts, vitest.config.ts, playwright.config.ts
docker-compose.yml, Dockerfile, .env.example
prisma/schema.prisma
prisma/seed.ts
prisma/donnees/categories-vetuste.json    # durées de vie (spec §9)
prisma/donnees/postes.json                # bibliothèque de prix de base
scripts/creer-compte.ts                   # création d'un compte agence (étape test)
src/domain/etats.ts            # échelle d'états, normalisation des libellés
src/domain/duree.ts            # durée d'occupation
src/domain/vetuste.ts          # % restant au locataire
src/domain/nombres.ts          # parsing saisie FR, formatage €
src/domain/recap.ts            # montants de ligne et récapitulatif
src/domain/statuts.ts          # transitions de statut dossier
src/db.ts                      # client Prisma
src/auth/motdepasse.ts, src/auth/otp.ts, src/auth/session.ts, src/auth/limiteur.ts
src/mail/envoyer.ts
src/stockage/stockage.ts       # interface + disque local + S3
src/fichiers/verifier.ts       # type réel, taille
src/fichiers/images-pdf.ts     # extraction des photos d'un PDF
src/ia/client.ts               # interface ClientIA + implémentation Claude + faux client
src/ia/schemas.ts              # schémas zod des sorties IA
src/ia/prompts.ts
src/ia/extraire-edl.ts
src/ia/comparer.ts
src/dossiers/construire-lignes.ts  # sortie IA -> lignes (prix + vétusté)
src/dossiers/depot.ts          # accès données dossier, toujours par agenceId
src/taches/file.ts             # pg-boss
src/taches/analyser-dossier.ts
src/worker.ts
src/export/pdf.ts
app/(public)/connexion/page.tsx, app/(public)/verification/page.tsx
app/(app)/layout.tsx           # garde de session
app/(app)/page.tsx             # accueil
app/(app)/dossiers/nouveau/page.tsx
app/(app)/dossiers/[id]/page.tsx
app/(app)/dossiers/[id]/imprimer/page.tsx
app/api/...                    # route handlers listés par tâche
src/ui/...                     # composants (shadcn) propres à l'app
tests/unit/..., tests/integration/..., tests/e2e/..., tests/fixtures/...
```

---

### Task 1: Socle du projet, états, durée et vétusté

**Files:**
- Create: `package.json`, `tsconfig.json`, `vitest.config.ts`, `.env.example`, `src/domain/etats.ts`, `src/domain/duree.ts`, `src/domain/vetuste.ts`
- Test: `tests/unit/etats.test.ts`, `tests/unit/duree.test.ts`, `tests/unit/vetuste.test.ts`

**Interfaces:**
- Produces:
  - `type Etat = "NF" | "BE" | "EU" | "ME" | "NC"`
  - `normaliserEtat(libelle: string): Etat` — insensible à la casse et aux accents. Table minimale : neuf/NF → NF ; bon état/BE/très bon/TB/correct → BE ; état d'usage/usagé/EU/usage normal/état moyen/moyen → EU ; mauvais état/ME/dégradé/HS/hors service/abîmé → ME ; vide, non constaté, NC, absent du relevé → NC.
  - `dureeOccupationAnnees(entree: Date | null, sortie: Date | null): { annees: number | null; erreur: null | "DATE_MANQUANTE" | "SORTIE_AVANT_ENTREE" }` — années = jours / 365,25, arrondi à 2 décimales.
  - `type CategorieVetuste = { code: string; libelle: string; type: "LINEAIRE" | "SANS_VETUSTE"; dureeVieAns: number | null }`
  - `pctLocataire(cat: CategorieVetuste, etatEntree: Etat, dureeAnnees: number | null): number | null`

- [ ] **Step 1: Initialiser le projet** dans `/home/user/comparatif-edl` (`git init`), y déplacer `/home/user/docs` → `docs/` et les committer, puis, depuis un dossier temporaire vide, `npx create-next-app@15 app-tmp --ts --tailwind --app --eslint --src-dir=false --import-alias "@/*"` et en recopier le contenu à la racine du projet, puis `npm i -D vitest` ; script `"test": "vitest run"`. Alias `@/` → racine dans `vitest.config.ts`.

- [ ] **Step 2: Écrire les tests qui échouent**

```ts
// tests/unit/vetuste.test.ts
const rev = { code: "REVETEMENT", libelle: "Revêtements", type: "LINEAIRE", dureeVieAns: 7 } as const;
const carrelage = { code: "L25", libelle: "Carrelage…", type: "LINEAIRE", dureeVieAns: 25 } as const;
const sans = { code: "SANS", libelle: "Sans vétusté", type: "SANS_VETUSTE", dureeVieAns: null } as const;
test("NF franchise 1 an", () => { expect(pctLocataire(rev, "NF", 0.5)).toBe(100); expect(pctLocataire(rev, "NF", 1)).toBe(100); });
test("NF grille 7 ans", () => { expect(pctLocataire(rev, "NF", 3)).toBe(66.67); expect(pctLocataire(rev, "NF", 5)).toBe(33.33); expect(pctLocataire(rev, "NF", 8)).toBe(0); });
test("BE grille", () => { expect(pctLocataire(rev, "BE", 0)).toBe(85.71); expect(pctLocataire(rev, "BE", 3)).toBe(42.86); expect(pctLocataire(rev, "BE", 6)).toBe(0); });
test("EU grille", () => { expect(pctLocataire(rev, "EU", 0)).toBe(40); expect(pctLocataire(rev, "EU", 2)).toBe(13.33); expect(pctLocataire(rev, "EU", 3)).toBe(0); });
test("NC traité comme BE", () => { expect(pctLocataire(rev, "NC", 3)).toBe(42.86); });
test("ME à l'entrée : rien", () => { expect(pctLocataire(rev, "ME", 1)).toBe(0); });
test("durée de vie 25 ans", () => { expect(pctLocataire(carrelage, "NF", 5)).toBe(83.33); });
test("sans vétusté", () => { expect(pctLocataire(sans, "EU", 10)).toBe(100); });
test("durée inconnue", () => { expect(pctLocataire(rev, "NF", null)).toBeNull(); expect(pctLocataire(sans, "NF", null)).toBe(100); });
```

```ts
// tests/unit/duree.test.ts
test("3 ans", () => expect(dureeOccupationAnnees(new Date("2021-12-01"), new Date("2024-12-01")).annees).toBe(3));
test("manquante", () => expect(dureeOccupationAnnees(null, new Date()).erreur).toBe("DATE_MANQUANTE"));
test("inversée", () => expect(dureeOccupationAnnees(new Date("2024-01-01"), new Date("2023-01-01"))).toEqual({ annees: null, erreur: "SORTIE_AVANT_ENTREE" }));
```

```ts
// tests/unit/etats.test.ts
test.each([["Très bon état","BE"],["Etat d'usage","EU"],["dégradé","ME"],["NEUF","NF"],["","NC"],["Usagé","EU"]])("%s", (l, e) => expect(normaliserEtat(l)).toBe(e));
```

- [ ] **Step 3: Vérifier l'échec** — Run: `npm test` — Expected: FAIL (modules introuvables).

- [ ] **Step 4: Implémenter** les trois modules. Formule unique pour `LINEAIRE` (L = dureeVieAns, d = durée ; NC → BE ; arrondi 2 décimales ; borné à [0,100]) :

```
NF : d <= 1 ? 100 : 100 × (1 − (d − 1)/(L − 1))
BE : 100 × (L − 1)/L − 100 × d/L
EU : 40 − 40 × d / (3L/7)
ME : 0
```
(Avec L = 7 on retrouve exactement la grille de la spec §9.)

- [ ] **Step 5: Vérifier** — Run: `npm test` — Expected: PASS.

- [ ] **Step 6: Commit** — `git add -A && git commit -m "feat: socle, états, durée d'occupation, vétusté"`

---

### Task 2: Nombres FR et récapitulatif

**Files:**
- Create: `src/domain/nombres.ts`, `src/domain/recap.ts`
- Test: `tests/unit/nombres.test.ts`, `tests/unit/recap.test.ts`

**Interfaces:**
- Consumes: rien.
- Produces:
  - `parserMontantCentimes(saisie: string): number | null` ; `parserNombre(saisie: string): number | null` ; `formaterEuros(centimes: number): string` (format `fr-FR`, ex. `1 234,50 €`).
  - `type LigneCalcul = { quantite: number; prixUnitaireCentimes: number | null; surDevis: boolean; montantDevisCentimes: number | null; pctLocataire: number | null }`
  - `montantsLigne(l: LigneCalcul): { brut: number | null; net: number | null }` — brut = surDevis ? montantDevis : round(quantite × prixUnitaire) ; net = round(brut × pct / 100) ; null si une donnée manque.
  - `calculerRecap(p: { lignes: LigneCalcul[]; autresRetenuesCentimes: number[]; depotCentimes: number | null }): Recap`
  - `type Recap = { depot: number; totalBrut: number; vetusteDeduite: number; netImputations: number; autresRetenues: number; netRetenu: number; totalDu: number; aRestituer: number; lignesIncompletes: number }`

- [ ] **Step 1: Tests qui échouent**

```ts
// tests/unit/nombres.test.ts
test.each([["12,50",1250],["1 234,5",123450],["12.5 €",1250],["0",0]])("%s", (s, c) => expect(parserMontantCentimes(s)).toBe(c));
test("invalide", () => { expect(parserMontantCentimes("abc")).toBeNull(); expect(parserMontantCentimes("-3")).toBeNull(); });
test("format", () => expect(formaterEuros(123450)).toBe("1 234,50 €")); // espaces insécables normalisés dans l'assertion
```

```ts
// tests/unit/recap.test.ts
const l = (o: Partial<LigneCalcul>): LigneCalcul => ({ quantite: 1, prixUnitaireCentimes: 10000, surDevis: false, montantDevisCentimes: null, pctLocataire: 50, ...o });
test("récap complet", () => {
  const r = calculerRecap({ lignes: [l({}), l({ quantite: 2, prixUnitaireCentimes: 2500, pctLocataire: 100 })], autresRetenuesCentimes: [3000], depotCentimes: 80000 });
  expect(r).toMatchObject({ totalBrut: 15000, vetusteDeduite: 5000, netImputations: 10000, autresRetenues: 3000, netRetenu: 13000, totalDu: 0, aRestituer: 67000, lignesIncompletes: 0 });
});
test("dû par le locataire", () => expect(calculerRecap({ lignes: [l({ prixUnitaireCentimes: 120000, pctLocataire: 100 })], autresRetenuesCentimes: [], depotCentimes: 80000 }).totalDu).toBe(40000));
test("dépôt absent", () => expect(calculerRecap({ lignes: [l({})], autresRetenuesCentimes: [], depotCentimes: null }).totalDu).toBe(5000));
test("sur devis sans montant et vétusté inconnue", () => {
  const r = calculerRecap({ lignes: [l({ surDevis: true }), l({ pctLocataire: null })], autresRetenuesCentimes: [], depotCentimes: 0 });
  expect(r.lignesIncompletes).toBe(2); expect(r.netImputations).toBe(0);
});
```

- [ ] **Step 2: Vérifier l'échec** — `npm test` — FAIL.
- [ ] **Step 3: Implémenter.** Les lignes incomplètes sont exclues de tous les totaux.
- [ ] **Step 4: Vérifier** — `npm test` — PASS.
- [ ] **Step 5: Commit** — `git commit -am "feat: saisie FR et récapitulatif dépôt de garantie"`

---

### Task 3: Base de données, données de référence, accès isolé par agence

**Files:**
- Create: `docker-compose.yml` (service `db` postgres:16 ; plus tard `app`, `worker`), `prisma/schema.prisma`, `prisma/seed.ts`, `prisma/donnees/categories-vetuste.json`, `prisma/donnees/postes.json`, `src/db.ts`, `src/domain/statuts.ts`, `src/dossiers/depot.ts`
- Test: `tests/unit/statuts.test.ts`, `tests/integration/depot.test.ts` (base de test `DATABASE_URL_TEST`, `prisma migrate reset --force` avant la suite)

**Interfaces:**
- Produces — modèles Prisma (noms exacts) :
  - `Agence { id, nom, email @unique, motDePasseHash, suspendue Boolean @default(false), creeLe }`
  - `Session { id, agenceId, jetonHash @unique, creeLe, expireLe, ip, userAgent }`
  - `CodeOtp { id, agenceId, codeHash, expireLe, tentatives Int @default(0) }`
  - `CategorieVetuste { id, code @unique, libelle, type (enum LINEAIRE|SANS_VETUSTE), dureeVieAns Int? }`
  - `Poste { id, code @unique, libelle, domaine, unite, prixCentimes Int, surDevisParDefaut Boolean, categorieId, majLe }`
  - `Dossier { id, agenceId, statut (A_TRAITER|EN_COURS|VALIDE), analyse (EN_ATTENTE|EN_COURS|TERMINEE|ECHEC), erreurAnalyse String?, avertissements Json @default("[]"), adresseLogement String?, locataireNom String?, nouvelleAdresse String?, dateEntree DateTime?, dateSortie DateTime?, depotCentimes Int?, champsAVerifier Json @default("[]"), resultatIA Json?, analyseTermineeLe DateTime?, creeLe, majLe }`
  - `Document { id, dossierId, type (ENTREE|SORTIE|DEVIS), nomFichier, cle, mime, taille }`
  - `Photo { id, dossierId, documentId String?, cle, page Int?, source (EXTRAITE|IMPORTEE), refIA String? }`
  - `Ligne { id, dossierId, piece, ordrePiece Int, ordre Int, element, etatEntree, obsEntree String?, etatSortie, obsSortie String?, travaux, domaine, categorieId, pctLocataire Float?, pctModifie Boolean, quantite Float, unite, prixUnitaireCentimes Int?, surDevis Boolean, montantDevisCentimes Int?, devisDocumentId String?, origine (BIBLIOTHEQUE|ESTIME_IA|MODIFIE|SUR_DEVIS), posteId String?, aVerifier Boolean }`
  - `LignePhoto { ligneId, photoId, @@id([ligneId, photoId]) }`
  - `AutreRetenue { id, dossierId, libelle, montantCentimes Int }`
  - Suppression d'un dossier : `onDelete: Cascade` sur tout ce qui en dépend.
- Produces — fonctions :
  - `statutApresOuverture(s: Statut, analyse: Analyse): Statut` (A_TRAITER + TERMINEE → EN_COURS ; sinon inchangé) ; `basculerValidation(s: Statut): Statut` (VALIDE ↔ EN_COURS).
  - `depot.ts` : `listerDossiers(agenceId, { recherche?, statut? })`, `compteurs(agenceId): { aTraiter: number; enCours: number; valides: number }`, `lireDossier(agenceId, id)` (null si autre agence), `creerDossier(agenceId, data)`, `majDossier(agenceId, id, patch)`, `supprimerDossier(agenceId, id)`, `majLigne(agenceId, ligneId, patch)`, `ajouterLigne(agenceId, dossierId, data)`, `supprimerLigne(agenceId, ligneId)`, `ajouterAutreRetenue / supprimerAutreRetenue(agenceId, …)`, `dossiersAnalysesDuMois(agenceId, mois: Date): number`. Toutes lèvent `NonTrouve` si la ressource n'appartient pas à l'agence.

- [ ] **Step 1: Données de référence.** `categories-vetuste.json` = les catégories de la spec §9 : `REVETEMENT` (7 ans : peinture, papier peint, sols plastiques, moquette, stratifié), `L5`, `L8`, `L10`, `L15`, `L20`, `L25` avec leurs libellés d'éléments, `DEFAUT` (10 ans), `SANS` (SANS_VETUSTE : clés, badges, télécommandes, nettoyage, éléments manquants). `postes.json` : ~60 petits postes courants (rebouchage trou de cheville, remplacement tringle, joint silicone, ampoule, cache prise, poignée de porte, abattant WC, flexible douche, nettoyage par pièce, clé, badge, télécommande…) avec prix TTC fourniture + pose indicatifs, plus les gros postes `surDevisParDefaut: true` (mise en peinture pièce, remplacement revêtement sol pièce, remise en état importante). Champ `"aValider": true` sur chaque prix : l'administratrice les contrôlera.
- [ ] **Step 2: Tests qui échouent** — `statuts.test.ts` sur les deux transitions ; `depot.test.ts` :

```ts
test("isolation", async () => {
  const a = await creerAgenceTest(); const b = await creerAgenceTest();
  const d = await creerDossier(a.id, {});
  expect(await lireDossier(b.id, d.id)).toBeNull();
  await expect(supprimerDossier(b.id, d.id)).rejects.toThrow(NonTrouve);
});
test("compteurs", async () => { /* 2 A_TRAITER, 1 EN_COURS, 3 VALIDE */ expect(await compteurs(a.id)).toEqual({ aTraiter: 2, enCours: 1, valides: 3 }); });
test("suppression en cascade", async () => { /* dossier avec lignes, photos, retenues → plus rien après supprimerDossier */ });
```
- [ ] **Step 3: Vérifier l'échec** — `docker compose up -d db && npm test` — FAIL.
- [ ] **Step 4: Implémenter** schéma, migration (`npx prisma migrate dev --name init`), seed (`npx prisma db seed`), `statuts.ts`, `depot.ts`.
- [ ] **Step 5: Vérifier** — `npm test` — PASS ; `npx prisma db seed` charge les catégories et ~60 postes.
- [ ] **Step 6: Commit** — `git commit -am "feat: schéma, données de référence, accès isolé par agence"`

---

### Task 4: Connexion sécurisée (mot de passe + code e-mail, session unique)

**Files:**
- Create: `src/auth/motdepasse.ts`, `src/auth/otp.ts`, `src/auth/session.ts`, `src/auth/limiteur.ts`, `src/mail/envoyer.ts`, `scripts/creer-compte.ts`, `app/(public)/connexion/page.tsx`, `app/(public)/verification/page.tsx`, `app/(app)/layout.tsx`, `app/api/auth/connexion/route.ts`, `app/api/auth/verification/route.ts`, `app/api/auth/deconnexion/route.ts`
- Test: `tests/integration/auth.test.ts`

**Interfaces:**
- Consumes: modèles `Agence`, `Session`, `CodeOtp`.
- Produces:
  - `hacherMotDePasse(mdp: string): Promise<string>` / `verifierMotDePasse(hash, mdp): Promise<boolean>` (argon2id). Mot de passe ≥ 12 caractères.
  - `demarrerConnexion(email, mdp, ip): Promise<{ ok: true; jetonEtape: string } | { ok: false; raison: "IDENTIFIANTS" | "LIMITE" | "SUSPENDU" }>` — envoie un code à 6 chiffres par e-mail (valide 10 min, 5 tentatives), `jetonEtape` en cookie httpOnly de 10 min.
  - `validerCode(jetonEtape, code, ip, userAgent): Promise<{ ok: true; jetonSession: string } | { ok: false; raison: "CODE" | "EXPIRE" | "TROP_DE_TENTATIVES" }>` — **supprime toutes les autres sessions de l'agence** et envoie l'e-mail « Nouvelle connexion à votre compte (date, navigateur). Si ce n'est pas vous… ».
  - `sessionCourante(): Promise<{ agenceId: string; agenceNom: string } | null>` (cookie `session`, httpOnly, Secure, SameSite=Lax, 12 h glissantes ; seul le hash SHA-256 du jeton est stocké).
  - `limiter(cle: string, max: number, fenetreMs: number): boolean` — 5 essais / 15 min par e-mail et par IP.
  - `envoyerMail(a: string, sujet: string, texte: string): Promise<void>` — SMTP via variables `SMTP_*` ; en développement écrit dans la console.
  - `npm run creer-compte -- --nom "Agence X" --email x@y.fr` affiche un mot de passe aléatoire à transmettre.

- [ ] **Step 1: Tests qui échouent**

```ts
test("connexion en deux temps", async () => { const r = await demarrerConnexion(email, mdp, "1.1.1.1"); expect(r.ok).toBe(true); const code = dernierCodeEnvoye(); expect((await validerCode(r.jetonEtape, code, ip, ua)).ok).toBe(true); });
test("session unique", async () => { const s1 = await seConnecter(); const s2 = await seConnecter(); expect(await sessionDepuisJeton(s1)).toBeNull(); expect(await sessionDepuisJeton(s2)).not.toBeNull(); expect(mailsEnvoyes().at(-1).sujet).toMatch(/Nouvelle connexion/); });
test("limite", async () => { for (let i = 0; i < 5; i++) await demarrerConnexion(email, "faux", ip); expect((await demarrerConnexion(email, mdp, ip))).toEqual({ ok: false, raison: "LIMITE" }); });
test("code faux 5 fois", async () => { /* 5 codes faux → TROP_DE_TENTATIVES même avec le bon ensuite */ });
test("compte suspendu", async () => { /* raison SUSPENDU */ });
```
(`sessionDepuisJeton` est l'utilitaire interne de `session.ts`, exporté pour les tests ; `dernierCodeEnvoye`/`mailsEnvoyes` lisent le transport mémoire de `envoyerMail` en test.)
- [ ] **Step 2: Vérifier l'échec** — `npm test` — FAIL.
- [ ] **Step 3: Implémenter** modules, routes, pages (formulaire e-mail + mot de passe, puis champ code à 6 chiffres), `app/(app)/layout.tsx` redirige vers `/connexion` sans session. Messages d'erreur génériques (« Identifiants incorrects »).
- [ ] **Step 4: Vérifier** — `npm test` — PASS.
- [ ] **Step 5: Commit** — `git commit -am "feat: connexion sécurisée, code e-mail, session unique"`

---

### Task 5: Stockage des fichiers, vérification et extraction des photos

**Files:**
- Create: `src/stockage/stockage.ts`, `src/fichiers/verifier.ts`, `src/fichiers/images-pdf.ts`, `app/api/fichiers/[id]/route.ts`
- Test: `tests/unit/verifier.test.ts`, `tests/integration/images-pdf.test.ts`, fixtures `tests/fixtures/edl-entree.pdf`, `tests/fixtures/edl-sortie.pdf` (EDL fictifs, deux logiciels différents, avec photos), `tests/fixtures/edl-110-photos.pdf` (généré par un script de fixture)

**Interfaces:**
- Produces:
  - `interface Stockage { ecrire(cle: string, data: Buffer, mime: string): Promise<void>; lire(cle: string): Promise<Buffer>; supprimer(cle: string): Promise<void> }` ; `stockage(): Stockage` — `STOCKAGE=local` (dossier `./.donnees`) ou `s3` (`S3_ENDPOINT`, `S3_BUCKET`, `S3_REGION`, clés ; chiffrement côté serveur activé). Clés : `agences/{agenceId}/dossiers/{dossierId}/{uuid}.{ext}`.
  - `verifierFichier(data: Buffer): { ok: true; mime: "application/pdf" | "image/jpeg" | "image/png" } | { ok: false; raison: "TYPE" | "TAILLE" }`
  - `extrairePhotosPdf(pdf: Buffer): Promise<{ photos: { page: number; data: Buffer }[]; avertissement: string | null }>` — via `pdfimages -png -p` dans un dossier temporaire ; ignore les images < 200 px de côté (logos, signatures) ; garde au plus 90 photos (les plus grandes) et renvoie alors `"110 photos trouvées, 90 conservées"` ; chaque photo réduite à 1600 px max (sharp, JPEG qualité 80).
  - `GET /api/fichiers/[id]` sert une `Photo` ou un `Document` uniquement si son dossier appartient à la session (sinon 404), `Cache-Control: private`.

- [ ] **Step 1: Tests qui échouent** — magic bytes PDF/JPEG/PNG acceptés, `.exe` renommé en `.pdf` refusé `TYPE`, 51 Mo refusé `TAILLE` ; `extrairePhotosPdf(edl-sortie.pdf)` renvoie le bon nombre de photos avec leurs pages ; `edl-110-photos.pdf` → 90 photos + avertissement ; accès à une photo d'une autre agence → 404.
- [ ] **Step 2: Vérifier l'échec** — `npm test` — FAIL.
- [ ] **Step 3: Implémenter.** `pdfimages` vient du paquet système `poppler-utils` (ajouté au Dockerfile en Task 13).
- [ ] **Step 4: Vérifier** — `npm test` — PASS.
- [ ] **Step 5: Commit** — `git commit -am "feat: stockage chiffré, contrôle des fichiers, extraction des photos"`

---

### Task 6: Lecture des EDL par l'IA

**Files:**
- Create: `src/ia/client.ts`, `src/ia/schemas.ts`, `src/ia/prompts.ts`, `src/ia/extraire-edl.ts`
- Test: `tests/unit/extraire-edl.test.ts` (faux client), `tests/ia/extraire-edl.reel.test.ts` (appel réel, lancé seulement avec `IA_TESTS_REELS=1`)

**Interfaces:**
- Produces:
  - `schemas.ts` (zod) :
    ```ts
    EdlExtrait = z.object({
      logiciel: z.string().nullable(),
      adresseLogement: z.string().nullable(),
      locataireNom: z.string().nullable(),
      nouvelleAdresseLocataire: z.string().nullable(),
      dateEtatDesLieux: z.string().nullable(),          // AAAA-MM-JJ
      dateEntreeDansLesLieux: z.string().nullable(),
      depotGarantieEuros: z.number().nullable(),
      champsIncertains: z.array(z.string()),
      pieces: z.array(z.object({
        nom: z.string(),
        elements: z.array(z.object({
          nom: z.string(), etatLibelle: z.string(), observation: z.string().nullable(), photoRefs: z.array(z.string()),
        })),
      })),
    })
    ```
  - `interface ClientIA { extraireEdl(e: { pdf: Buffer; photos: { ref: string; page: number; jpeg: Buffer }[]; role: "ENTREE" | "SORTIE" }): Promise<EdlExtrait>; comparer(e: EntreeComparaison): Promise<Comparaison> }` (`EntreeComparaison`/`Comparaison` définis en Task 7) ; `clientIA(): ClientIA` (Claude si `IA_FAUSSE` absent) ; `class FauxClientIA implements ClientIA` qui renvoie des fixtures JSON.
  - `class ErreurIA extends Error { code: "REFUS" | "ILLISIBLE" | "TECHNIQUE" }`
- Implémentation Claude (`client.ts`) : documents PDF en bloc `document` base64, puis pour chaque photo un bloc texte `Photo ${ref} (page ${page})` suivi du bloc `image` ; sortie structurée via `client.messages.parse` + `output_config: { format: zodOutputFormat(EdlExtrait), effort }`, `max_tokens: 32000`. Activer le repli serveur en cas de refus (`betas: ["server-side-fallback-2026-07-01"]`, `fallbacks: "default"`) si le SDK installé l'accepte avec `parse` (vérifier au compilateur ; sinon s'en passer). `stop_reason === "refusal"` → `ErreurIA("REFUS")` ; `parsed_output` null → `ErreurIA("ILLISIBLE")` ; erreurs d'API typées → `ErreurIA("TECHNIQUE")`. Une image scannée seule (sans PDF) est envoyée comme bloc `image`.
- Prompt (`prompts.ts`, en français) : rôle « expert en états des lieux » ; recopier les états tels qu'écrits (la normalisation est faite par le code) ; rattacher chaque photo à l'élément qu'elle montre via `photoRefs` ; ne jamais inventer : mettre `null` et lister le champ dans `champsIncertains` ; la nouvelle adresse est en général dans l'EDL de sortie.

- [ ] **Step 1: Tests qui échouent** — avec `FauxClientIA` : `extraireEdl` renvoie un objet validé par `EdlExtrait` ; une fixture JSON invalide lève `ErreurIA("ILLISIBLE")`. Test réel (optionnel) sur `edl-sortie.pdf` : `nouvelleAdresseLocataire` non nulle, ≥ 3 pièces, au moins une `photoRefs` non vide.
- [ ] **Step 2: Vérifier l'échec** — `npm test` — FAIL.
- [ ] **Step 3: Implémenter.**
- [ ] **Step 4: Vérifier** — `npm test` — PASS ; `IA_TESTS_REELS=1 npx vitest run tests/ia` — PASS (si clé disponible).
- [ ] **Step 5: Commit** — `git commit -am "feat: lecture des EDL par l'IA"`

---

### Task 7: Comparaison entrée/sortie et construction des lignes

**Files:**
- Create: `src/ia/comparer.ts`, `src/dossiers/construire-lignes.ts` ; modifier `src/ia/schemas.ts`, `src/ia/prompts.ts`
- Test: `tests/unit/construire-lignes.test.ts`

**Interfaces:**
- Consumes: `EdlExtrait`, `normaliserEtat`, `pctLocataire`, `dureeOccupationAnnees`, modèles `Poste`, `CategorieVetuste`.
- Produces:
  - `EntreeComparaison = { entree: EdlExtrait; sortie: EdlExtrait; postes: { code: string; libelle: string; unite: string; domaine: string }[]; categories: { code: string; libelle: string }[] }`
  - `Comparaison` (zod) : `{ constats: { piece: string; element: string; type: "DEGRADATION" | "USURE_NORMALE" | "MANQUANT" | "NETTOYAGE" | "SECURITE"; etatEntreeLibelle: string; observationEntree: string | null; etatSortieLibelle: string; observationSortie: string | null; travaux: string; domaine: string; categorieCode: string; posteCode: string | null; quantite: number; unite: string; prixEstimeEuros: number | null; photoRefs: string[]; incertain: boolean }[] }`
  - `construireLignes(c: Comparaison, ctx: { postes: Poste[]; categories: CategorieVetuste[]; dureeAnnees: number | null }): { lignes: NouvelleLigne[]; horsTableau: Comparaison["constats"] }` — `NouvelleLigne` = champs de `Ligne` sans `id`/`dossierId` + `photoRefs: string[]`.
- Règles (spec §8–9) :
  - Seuls `DEGRADATION`, `MANQUANT`, `NETTOYAGE` deviennent des lignes ; `USURE_NORMALE` et `SECURITE` vont dans `horsTableau` (conservés dans `Dossier.resultatIA` pour l'étape 2).
  - `MANQUANT` et `NETTOYAGE` → catégorie `SANS`.
  - `posteCode` connu → prix du poste, origine `BIBLIOTHEQUE` ; si `surDevisParDefaut` → `surDevis: true`, prix null, origine `SUR_DEVIS`. Sinon `prixEstimeEuros` → origine `ESTIME_IA`. `categorieCode` inconnu → `DEFAUT`.
  - `pctLocataire` = `pctLocataire(cat, normaliserEtat(etatEntreeLibelle), dureeAnnees)`. `aVerifier` = `incertain` ou état d'entrée `NC`.
  - Ordre : pièces dans l'ordre de l'EDL de sortie (`ordrePiece`), puis ordre d'apparition.
- Prompt de comparaison : rapprocher les pièces malgré des noms différents (« Chambre 1 » / « Chambre parentale ») ; une dégradation = une ligne ; usure normale (NF→BE, BE→EU, NF→EU sans dégradation précise) → `USURE_NORMALE` ; DAAF absent/défectueux, prise arrachée, fils dénudés, garde-corps abîmé → `SECURITE` ; choisir `posteCode` dans la liste fournie, sinon `null` + `prixEstimeEuros` TTC fourniture + pose au prix du marché français ; quantités réalistes (m² de mur d'une pièce, nombre de trous…).

- [ ] **Step 1: Tests qui échouent**

```ts
test("poste de bibliothèque + vétusté", () => {
  const { lignes } = construireLignes(comp([{ type: "DEGRADATION", posteCode: "TRINGLE", etatEntreeLibelle: "Neuf", categorieCode: "L10", quantite: 1 }]), { postes, categories, dureeAnnees: 3 });
  expect(lignes[0]).toMatchObject({ origine: "BIBLIOTHEQUE", prixUnitaireCentimes: postes.find(p => p.code === "TRINGLE")!.prixCentimes, pctLocataire: 77.78 });
});
test("gros poste sur devis", () => { /* posteCode PEINTURE_PIECE → surDevis true, origine SUR_DEVIS, prix null */ });
test("estimation IA", () => { /* posteCode null, prixEstimeEuros 18.5 → 1850, ESTIME_IA */ });
test("usure normale et sécurité hors tableau", () => { /* 1 USURE_NORMALE + 1 SECURITE → 0 ligne, 2 horsTableau */ });
test("manquant sans vétusté", () => { /* clé manquante, durée 6 ans → pct 100 */ });
test("non constaté à vérifier", () => { /* etatEntreeLibelle "" → aVerifier true, pct comme BE */ });
test("durée inconnue", () => { /* dureeAnnees null → pct null */ });
test("catégorie inconnue → DEFAUT", () => {});
```
- [ ] **Step 2: Vérifier l'échec** — `npm test` — FAIL.
- [ ] **Step 3: Implémenter** `construireLignes` et `comparer` (même mécanique d'appel que Task 6, schéma `Comparaison`).
- [ ] **Step 4: Vérifier** — `npm test` — PASS.
- [ ] **Step 5: Commit** — `git commit -am "feat: comparaison entrée/sortie et lignes d'imputation"`

---

### Task 8: Analyse en tâche de fond

**Files:**
- Create: `src/taches/file.ts`, `src/taches/analyser-dossier.ts`, `src/worker.ts` ; script `"worker": "tsx src/worker.ts"`
- Test: `tests/integration/analyser-dossier.test.ts` (avec `FauxClientIA`)

**Interfaces:**
- Consumes: `extrairePhotosPdf`, `ClientIA`, `construireLignes`, `depot.ts`, `stockage()`.
- Produces:
  - `planifierAnalyse(dossierId: string): Promise<void>` (pg-boss, file `analyse-dossier`, 2 tentatives, délai 10 min).
  - `analyserDossier(dossierId: string, ia: ClientIA): Promise<void>` :
    1. `analyse = EN_COURS`.
    2. Pour ENTREE et SORTIE : photos extraites (PDF) ou fichiers image eux-mêmes ; enregistrer chaque `Photo` (`refIA` = `E1…`/`S1…`) ; `ia.extraireEdl` (les deux en parallèle).
    3. Remplir le dossier : adresse, locataire, nouvelle adresse, `dateEntree` (= date de l'EDL d'entrée, à défaut `dateEntreeDansLesLieux`), `dateSortie` (= date de l'EDL de sortie), dépôt si non saisi, `champsAVerifier` (union des `champsIncertains`), `avertissements` (photos plafonnées ; `SORTIE_AVANT_ENTREE` → « Les dates semblent inversées : vérifiez que les documents sont dans les bonnes zones »).
    4. `ia.comparer` puis `construireLignes` ; créer les lignes et les `LignePhoto` via `refIA` ; `resultatIA` = `{ horsTableau }`.
    5. `analyse = TERMINEE`, `analyseTermineeLe = now`, `statut = A_TRAITER`.
    6. Toute erreur → `analyse = ECHEC`, `erreurAnalyse` = message lisible (`REFUS` / `ILLISIBLE` → « Le document n'a pas pu être lu. Vérifiez qu'il s'agit bien d'un état des lieux lisible. » ; `TECHNIQUE` → « Le service d'analyse est momentanément indisponible. Réessayez. »). Une relance supprime d'abord les lignes et photos extraites existantes.

- [ ] **Step 1: Tests qui échouent** — analyse complète sur fixtures → lignes créées avec photos rattachées, `nouvelleAdresse` remplie, statut `A_TRAITER` ; faux client qui lève `ErreurIA("ILLISIBLE")` → `ECHEC` + message ; relance après échec → pas de doublons ; documents inversés → avertissement.
- [ ] **Step 2: Vérifier l'échec** — `npm test` — FAIL.
- [ ] **Step 3: Implémenter.**
- [ ] **Step 4: Vérifier** — `npm test` — PASS.
- [ ] **Step 5: Commit** — `git commit -am "feat: analyse des dossiers en tâche de fond"`

---

### Task 9: Accueil

**Files:**
- Create: `app/(app)/page.tsx`, `src/ui/compteurs.tsx`, `src/ui/liste-dossiers.tsx`, `src/ui/entete.tsx` ; installer shadcn/ui (`button`, `card`, `input`, `badge`, `table`, `dialog`, `dropdown-menu`, `toast`)
- Test: `tests/e2e/accueil.spec.ts`

**Interfaces:**
- Consumes: `compteurs`, `listerDossiers`, `sessionCourante`.
- Produces: page conforme à l'esquisse de la spec §6.1 : en-tête (logo, nom de l'agence, menu Déconnexion) ; trois cartes **À traiter / En cours / Validés** cliquables (filtrent la liste) ; bouton principal **« + Créer un dossier »** ; recherche (adresse, locataire) ; liste : adresse, locataire, date de sortie, badge de statut, date limite indicative de restitution (sortie + 1 mois ; « + 2 mois si différences » en info-bulle), et badge « Analyse en cours… » / « Analyse impossible » selon `analyse`. Liste vide : message d'accueil et bouton de création. Design : sobre, aéré, une couleur d'accent, typographie Inter.

- [ ] **Step 1: Test e2e qui échoue** — connecté (fixture de session), 3 dossiers seedés → compteurs affichés `1 / 1 / 1` ; clic « En cours » → 1 ligne ; recherche « Lilas » → la bonne ligne ; « Créer un dossier » → `/dossiers/nouveau`.
- [ ] **Step 2: Vérifier l'échec** — `npx playwright test tests/e2e/accueil.spec.ts --trace off` — FAIL.
- [ ] **Step 3: Implémenter.**
- [ ] **Step 4: Vérifier** — même commande — PASS.
- [ ] **Step 5: Commit** — `git commit -am "feat: page d'accueil"`

---

### Task 10: Création d'un dossier par glisser-déposer

**Files:**
- Create: `app/(app)/dossiers/nouveau/page.tsx`, `src/ui/zone-depot.tsx`, `app/api/dossiers/route.ts` (POST multipart), `app/api/dossiers/[id]/etat/route.ts` (GET état d'analyse), `app/api/dossiers/[id]/relancer/route.ts`
- Test: `tests/e2e/creation.spec.ts` (worker lancé avec `IA_FAUSSE=1`)

**Interfaces:**
- Consumes: `verifierFichier`, `stockage()`, `creerDossier`, `planifierAnalyse`.
- Produces: deux zones « État des lieux d'entrée » et « État des lieux de sortie » (glisser-déposer ou clic ; plusieurs fichiers par zone ; nom + taille + retrait) ; champ facultatif « Dépôt de garantie (€) » (`parserMontantCentimes`) ; bouton « Lancer l'analyse » actif quand les deux zones ont au moins un fichier. Après envoi : écran de progression (étapes « Lecture de l'entrée », « Lecture de la sortie », « Comparaison ») qui interroge `GET /api/dossiers/[id]/etat` toutes les 3 s et ouvre le dossier à la fin ; en échec : message + bouton « Relancer ». Fichier refusé : message sous la zone (« Format non accepté : PDF, JPEG ou PNG, 50 Mo maximum »).

- [ ] **Step 1: Test e2e qui échoue** — dépôt des deux fixtures → progression → arrivée sur le dossier avec ≥ 1 ligne ; dépôt d'un `.txt` → message de refus ; bouton inactif avec une seule zone remplie.
- [ ] **Step 2: Vérifier l'échec** — `npx playwright test tests/e2e/creation.spec.ts --trace off` — FAIL.
- [ ] **Step 3: Implémenter.**
- [ ] **Step 4: Vérifier** — PASS.
- [ ] **Step 5: Commit** — `git commit -am "feat: création de dossier par glisser-déposer"`

---

### Task 11: Écran du dossier — tableau, photos, récapitulatif, statuts

**Files:**
- Create: `app/(app)/dossiers/[id]/page.tsx`, `src/ui/entete-dossier.tsx`, `src/ui/tableau-imputations.tsx`, `src/ui/cellule-editable.tsx`, `src/ui/photos-ligne.tsx`, `src/ui/recapitulatif.tsx`, `src/ui/autres-retenues.tsx` ; routes `app/api/dossiers/[id]/route.ts` (PATCH en-tête, DELETE), `app/api/dossiers/[id]/lignes/route.ts` (POST), `app/api/lignes/[id]/route.ts` (PATCH, DELETE), `app/api/lignes/[id]/photos/route.ts` (POST import, PUT choix parmi les photos existantes, DELETE retrait), `app/api/lignes/[id]/devis/route.ts` (POST PDF), `app/api/dossiers/[id]/retenues/route.ts` (POST, DELETE), `app/api/dossiers/[id]/validation/route.ts` (POST bascule)
- Test: `tests/e2e/dossier.spec.ts`, `tests/integration/api-lignes.test.ts`

**Interfaces:**
- Consumes: `depot.ts`, `montantsLigne`, `calculerRecap`, `pctLocataire`, `dureeOccupationAnnees`, `statutApresOuverture`, `basculerValidation`, `parserMontantCentimes`, `parserNombre`, `formaterEuros`.
- Produces (comportements) :
  - Ouverture : applique `statutApresOuverture`.
  - **En-tête** éditable : adresse du logement, locataire, nouvelle adresse, dates d'entrée et de sortie, durée calculée (ou « à compléter » / alerte d'inversion), dépôt. Les champs de `champsAVerifier` portent un badge orange « à vérifier ». Changer une date recalcule `pctLocataire` de toutes les lignes dont `pctModifie` est faux.
  - **Bandeau d'avertissements** (`avertissements`).
  - **Tableau** : regroupé par pièce (intertitre repliable + sous-total net), une ligne par dégradation, colonnes de la spec §6.3 (Pièce implicite par le groupe, Élément, État entrée, État sortie, Photo, Travaux, Domaine, Vétusté %, Qté, Unité, PU TTC, Total TTC brut → net). Cellules éditables au clic (Entrée valide, Échap annule) ; saisie invalide → bordure rouge + message, valeur inchangée. Modifier prix ou quantité → origine `MODIFIE` ; modifier le % → `pctModifie: true`. Pastille d'origine du prix (Bibliothèque / Estimé IA / Modifié / Sur devis). Menu de ligne : « Passer sur devis » / « Revenir au prix », « Joindre le devis » (PDF), « Supprimer ». Bouton « + Ajouter une ligne » par pièce et « + Ajouter une pièce ». Lignes `aVerifier` surlignées. Ligne sur devis sans montant : « montant manquant ».
  - **Photos** : vignette(s) cliquable(s) (agrandissement, photo d'entrée en comparaison si l'élément en a une) ; bouton « Changer / ajouter une photo » → dialogue avec onglet « Importer » (glisser-déposer, JPEG/PNG) et onglet « Choisir dans les EDL » (grille de toutes les photos du dossier).
  - **Autres retenues** : lignes libres libellé + montant.
  - **Récapitulatif** (carte fixe à droite sur grand écran, en bas sinon) : dépôt, total brut, vétusté déduite, net des imputations, autres retenues, net retenu, puis en gras **Total dû par le locataire** ou **Somme à restituer** ; mention des lignes incomplètes.
  - Actions : « Valider le dossier » / « Repasser en cours » ; « Imprimer » et « Télécharger le PDF » (Task 12) ; « Supprimer le dossier » avec confirmation (saisir « SUPPRIMER »).
  - Toutes les routes vérifient la session et l'appartenance (404 sinon).

- [ ] **Step 1: Tests qui échouent** — intégration : PATCH d'une ligne d'une autre agence → 404 ; PATCH prix `"12,50"` → 1250 + origine `MODIFIE` ; changement de `dateEntree` → pct recalculé sauf ligne `pctModifie`. E2E : édition d'un prix met à jour sous-total de la pièce et récapitulatif ; saisie `abc` → message, valeur inchangée ; passer une ligne sur devis puis saisir 450 € ; import d'une photo sur une ligne ; ajout d'une autre retenue « Loyer impayé 300 € » → net retenu +300 ; Valider → statut Validé, puis édition toujours possible ; suppression du dossier → retour à l'accueil, compteurs mis à jour.
- [ ] **Step 2: Vérifier l'échec** — `npm test && npx playwright test tests/e2e/dossier.spec.ts --trace off` — FAIL.
- [ ] **Step 3: Implémenter.**
- [ ] **Step 4: Vérifier** — PASS.
- [ ] **Step 5: Commit** — `git commit -am "feat: écran du dossier, édition, photos, récapitulatif"`

---

### Task 12: Impression et PDF

**Files:**
- Create: `app/(app)/dossiers/[id]/imprimer/page.tsx`, `src/export/pdf.ts`, `app/api/dossiers/[id]/pdf/route.ts`, `src/ui/document-imputations.tsx`
- Test: `tests/integration/pdf.test.ts`, ajout à `tests/e2e/dossier.spec.ts`

**Interfaces:**
- Consumes: données du dossier, `calculerRecap`, `formaterEuros`.
- Produces:
  - Page d'impression A4 (CSS `@page { size: A4; margin: 15mm }`) : en-tête (nom de l'agence, adresse du logement, locataire, nouvelle adresse, dates, durée), tableau par pièce avec vignettes photo (max 2 par ligne), récapitulatif, pied de page « Document établi sur la base des états des lieux fournis ; montants proposés, vérifiés et validés par l'agence. » et numéros de page. Le bouton « Imprimer » ouvre cette page et appelle `window.print()`.
  - `genererPdf(agenceId: string, dossierId: string): Promise<Buffer>` — Playwright Chromium charge la page d'impression avec un jeton interne à usage unique (60 s, lié au dossier et à l'agence) et appelle `page.pdf({ format: "A4", printBackground: true })`. `GET /api/dossiers/[id]/pdf` renvoie `Imputations-<adresse>-<date>.pdf`.
- (Courrier de restitution, Word et partie détachable : étape 2.)

- [ ] **Step 1: Tests qui échouent** — `genererPdf` d'un dossier seedé produit un PDF (`%PDF` en tête) dont le texte (`pdftotext`) contient le total dû formaté et le nom de chaque pièce ; jeton réutilisé ou d'une autre agence → 404. E2E : « Télécharger le PDF » déclenche un téléchargement.
- [ ] **Step 2: Vérifier l'échec** — FAIL.
- [ ] **Step 3: Implémenter.**
- [ ] **Step 4: Vérifier** — PASS.
- [ ] **Step 5: Commit** — `git commit -am "feat: impression et export PDF"`

---

### Task 13: Mise en service pour la phase de test

**Files:**
- Create: `Dockerfile` (Node 22 + `poppler-utils` + Chromium de Playwright), compléter `docker-compose.yml` (services `db`, `app`, `worker`, volume de données), `.env.example` complet, `README.md` (démarrage, création d'un compte, variables), `tests/e2e/parcours-complet.spec.ts`
- Test: `tests/e2e/parcours-complet.spec.ts`

**Interfaces:**
- Consumes: tout ce qui précède.
- Produces: `docker compose up --build` démarre l'application sur le port 3000 ; `docker compose exec app npm run creer-compte -- --nom … --email …` crée le compte de l'administratrice ; en-têtes de sécurité (CSP stricte, HSTS, `X-Frame-Options: DENY`, `Referrer-Policy: same-origin`) dans `next.config.ts` ; sauvegarde quotidienne de la base décrite dans le README (`pg_dump` planifié).

- [ ] **Step 1: Test e2e qui échoue** — parcours complet avec `IA_FAUSSE=1` : connexion (code lu dans le transport mail de test) → création du dossier avec les deux fixtures → analyse → modification d'un prix → validation → PDF téléchargé → compteur « Validés » = 1.
- [ ] **Step 2: Vérifier l'échec** — `docker compose up -d --build && npx playwright test tests/e2e/parcours-complet.spec.ts --trace off` — FAIL.
- [ ] **Step 3: Implémenter.**
- [ ] **Step 4: Vérifier** — `npm test && npx playwright test --trace off` — tout PASS ; puis un essai réel avec `ANTHROPIC_API_KEY` sur deux vrais EDL anonymisés fournis par l'administratrice.
- [ ] **Step 5: Commit** — `git commit -am "chore: conteneurs et mise en service de la phase de test"`

---

## Hors de cette étape (étapes 2 et 3 de la spec)

Courrier de restitution PDF/Word et envoi par e-mail à l'utilisateur ; partie détachable (alertes sécurité, charges propriétaires — les données sont déjà conservées dans `resultatIA.horsTableau`) ; historique des modifications ; logo et coordonnées de l'agence ; espace administrateur (bibliothèque, propositions IA, grilles, comptes, administrateurs) ; postes autorisés et alertes de connexion ; abonnements ; CGU/CGV ; application installable ; choix de l'hébergeur UE de production.
