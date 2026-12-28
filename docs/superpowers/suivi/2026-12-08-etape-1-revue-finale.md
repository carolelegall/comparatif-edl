# Final review — étape 1 « cœur » (d84e7b8..ec7fa10)

Reviewer: final cross-cutting review (single pass by one reviewer, no sub-reviewers). Read-only: the tree was not modified (`git status` is clean after the review).
Method: commit list and stat from the package. Then the working tree was read directly: every route handler under `app/api` and `app/(impression)`, all pages, `middleware.ts`, `instrumentation.ts`, `next.config.ts`, `Dockerfile`, `docker-compose.yml`, `prisma/schema.prisma`, `src/{auth,dossiers,taches,export,agence,fichiers,stockage,domain,config,ia/client}` and the main UI seams (`ecran-dossier`, `progression-analyse`, `recapitulatif`, `declencheur-impression`, `liste-dossiers`, `api-dossier`). I also read the pg-boss 12.41 worker source (`node_modules/pg-boss/dist/manager.js`) to check how retries behave after a handler overruns its time limit.

Verification run during the review:
- `npx vitest run`: 36 files passed, 1 skipped (real-AI test gated by `IA_TESTS_REELS`). 294 tests passed, 1 skipped.
- `npx tsc --noEmit` and `npx eslint .`: clean.
- `CI=1 npx playwright test`: 48 passed, 1 skipped (`CAPTURE_DOSSIER` screenshot helper), 1.1 min.

## Strengths

- **Agency isolation is consistent from end to end.** I checked every handler under `app/api` (dossiers, `[id]`, etat, lignes, pdf, relancer, retenues, validation, fichiers, lignes/[id], devis, photos, agence, agence/logo).
  - Each one is wrapped in `avecSession`, and the auth routes are public on purpose.
  - Each one passes `session.agenceId` into a data function that filters on `agenceId` or `dossier: { agenceId }`, including the cross-entity checks: photo choice limited to the same dossier, devis limited to the same dossier, retenue checked against dossier and agency.
  - The three routes without a session are the print page, the print photo and the agency logo. They are protected by a DB-stored single-use token or by HMAC signatures bound to dossier+photo or agency+file, with distinct prefixes. Each returns 404 without revealing whether the resource exists.
  - Pages read the session again themselves rather than relying on the layout.
- **Storage keys are never influenced by an attacker.** Keys are built only from the session's agenceId, DB cuids and `randomUUID()`. On top of that, `verifierCle` and the root-prefix check in `StockageLocal` add defence in depth. The logo route only compares `f` with the stored key.
- **Money and percentages come from one source of truth.** `montantsLigne` and `calculerRecap` are used by the screen, the subtotals, the print document and, through the print page, the PDF. `pctLocataire` is used by line building, server recompute on date change and server recompute on état change. Manual percentages are rounded in a single place (`arrondi2`). The vétusté formulas match spec §9 for L=7 (NF 100 % then −16,67/yr; BE 85,71 − 14,29·d; EU 40 − 13,33·d) and the scaled rule for 5/8/10/15/20/25. Carrelage, faïence and parquet massif are in L25. NC is treated as BE and flagged.
- **The analysis claim and publish guards are careful.** Every write is conditioned on `analyseDebutLe = debut`, a superseded run cleans up its own files, and stale detection is shared by `etatAnalyseEffectif`, relancer, the etat route, the home badges and the dossier page.
- **Security headers:** nonce CSP plus `force-dynamic` at the root, so no page is prerendered without a nonce. Fixed headers apply everywhere, uploaded files get a per-file CSP, and secrets are kept out of the PDF error logs (`messageSansJeton`).
- **The test DB guards** (`_test` / `_e2e` suffix checks before `DROP SCHEMA`) make it hard to wipe a non-test database by accident.

## Issues

### Critical (must fix)

**C1. When a pg-boss handler overruns 10 min, the retry re-analyses a TERMINEE dossier and wipes the agency's edits.**
- Files: `src/taches/file.ts:7` (`expireInSeconds: 600`, `retryLimit: 1`); `src/taches/analyser-dossier.ts:154` (claim accepts any `analyse != EN_COURS`, TERMINEE included); `:257` (`statut: "A_TRAITER"`); `:262` (`tx.ligne.deleteMany`).
- How pg-boss 12 behaves (`manager.js` ~l.722 and `overrunMessage`): when a handler exceeds `expireInSeconds`, its job is failed and put back for retry. The handler is not stopped. The worker fetches nothing until the handler returns, then picks up the retry.
- Scenario:
  1. A real Opus analysis takes more than 10 min. That is plausible: up to 3 sequential streamed calls with `max_tokens: 32000`, large PDFs with up to 90 photos, `IA_EFFORT` high/xhigh, and SDK retries.
  2. Run 1 finishes and writes TERMINEE. The user opens the dossier (statut becomes EN_COURS) and starts editing prices, percentages and photos, and attaching a devis.
  3. The worker now runs the retry, `derniereTentative = true`. The claim matches TERMINEE because it is "not EN_COURS", and the analysis runs again: a second paid AI run.
  4. At the end the retry deletes every line, so all manual edits are lost. LignePhoto rows go with the lines; imported photos and devis Documents become orphans. The statut is reset to A_TRAITER.
  5. If the second run fails instead (ILLISIBLE is not deterministic), a dossier that was fine flips to the "L'analyse n'a pas abouti" screen. From there « Relancer » wipes it too.
- The open dossier screen does not poll, so the user gets no warning.
- Related variant (deferred minor l.85): an analysis that legitimately runs more than 15 min is shown as "interrompue" and can be relaunched. The new run supersedes the old one, whose result is thrown away, so the cost is doubled. This can repeat on large dossiers.
- Fix:
  - (a) Claim only `analyse = EN_ATTENTE`, or an EN_COURS run that is stale or has no start date. Creation and relancer already set EN_ATTENTE, and so does the retry path. Update the test "relance après échec puis après succès", which currently enshrines re-claiming TERMINEE.
  - (b) Make the time limits consistent: pg-boss expiry above the longest realistic analysis, an SDK `timeout` per call, `DELAI_ANALYSE_PERIMEE_MS` above the expiry, and `job.signal` passed to the SDK so an expired run actually stops.
  - (c) Add an integration test: claim on a TERMINEE dossier → no-op.

### Important (should fix before merge)

**I1. A dossier whose analysis is not TERMINEE cannot be deleted. Failed dossiers stay on the home page forever.**
- Files: `app/(app)/dossiers/[id]/page.tsx:19` renders only `ProgressionAnalyse` for any state other than TERMINEE. `ProgressionAnalyse` offers only « Relancer ». The home list has no delete action. `SupprimerDossier` exists only in `EcranDossier`.
- Scenario: an agent drops the wrong file, or an unreadable scan, or a file with no EDL ("Il manque l'état des lieux…"). The analysis ends in ECHEC, and relancer fails the same way every time. The dossier stays forever:
  - in "À traiter" (counter included), with an « Analyse impossible » badge;
  - with its uploaded personal data kept and no way for the agency to remove it. This is an RGPD concern.
- The orphan EN_ATTENTE dossiers left by a crash during upload (deferred l.89) end up in the same undeletable state.
- Fix: add « Supprimer le dossier » (with the existing confirmation dialog) to the failure screen, and ideally a « Recommencer avec d'autres documents » link to /dossiers/nouveau. The DELETE API already works for every state.

**I2. Losing the session in the middle of work (single-session rule) is not handled by the UI.**
- Files: `src/ui/ecran-dossier.tsx:69`, `src/ui/api-dossier.ts`, `src/ui/progression-analyse.tsx` (deferred M7), `src/auth/otp.ts:114`.
- With one shared login per agency, a colleague logging in on another workstation revokes the current session. This is expected to happen routinely.
- What the user sees next:
  - Every edit shows the toast « L'enregistrement a échoué. Non authentifié. » and the typed value disappears.
  - The progress screen polls a 401 forever without saying anything.
  - « Imprimer » opens a 404 page.
  - « Télécharger le PDF » fails in the browser's download bar.
  - Nothing explains what happened or sends the user to /connexion.
- Fix: in `appelerApi` (and in the polling), on 401 redirect to `/connexion?raison=deconnecte`, and show « Vous avez été déconnecté : une autre connexion à votre compte a eu lieu. Reconnectez-vous. » Give the print page the same redirect instead of `notFound()` when there is no token and no session.

**I3. PDF download errors are never shown to the user.**
- File: `src/ui/recapitulatif.tsx:57`, where `<a href=/api/dossiers/[id]/pdf download>` is used.
- The route returns carefully written French JSON messages: 503 « momentanément indisponible, réessayez » (more than 2 renders in progress, by design), 500, 401 and 404. With a plain download link, the browser shows only a generic failed-download message (or saves the JSON body), never that text.
- The 503 path is an expected load behaviour, so non-technical users will meet it.
- Fix: fetch the PDF from a button handler (blob → object URL → click). On error, show `erreur` in a toast and keep a spinner while generating. This also lets the button be disabled while edits are being saved (see m3).

**I4. The README's Nginx guidance would break every real upload.**
- File: `README.md:86-93`.
- The README gives Nginx header examples but not `client_max_body_size`. Nginx's default is 1 Mo, so any EDL PDF over 1 Mo (almost all of them; the app allows 50 Mo per file and 200 Mo per request) gets a 413 HTML page from Nginx, and the creation screen shows a generic error.
- Fix: document `client_max_body_size 210m;`, and consider `proxy_request_buffering off;` and `proxy_read_timeout 120s;`. Caddy and Traefik have no default limit; say so.

### Minor (new in this review)

- **m1** `src/dossiers/depot.ts:95-119`: `listerDossiers` loads full rows, including `resultatIA`, the entire AI extraction JSON, for every dossier on the home page. It has no pagination (deferred). Select only the displayed columns. This is cheap and limits growth.
- **m2** The API accepts edits while the analysis is not TERMINEE (header PATCH, adding a line, retenues). A later publish overwrites the header and deletes the lines. The UI does not expose this, so it is low risk; a 409 guard in `modifierEntete` and `ajouterLigneVierge` would close it.
- **m3** `src/ui/recapitulatif.tsx:47-57`: « Valider » is disabled while saves are pending, but « Imprimer » and « Télécharger le PDF » are not. A value committed on blur by the same click can race the PDF render, so the PDF may miss the last edit. This is fixed naturally by I3.
- **m4** `src/dossiers/creer-depuis-requete.ts:62` together with `src/taches/demarrer.ts`: if queueing fails at creation, the dossier is marked ECHEC « relançable », then deleted right away by the creation cleanup. The user must upload again (up to 200 Mo). This is acceptable, but the doc comment in `demarrer.ts` promises otherwise. Keep the dossier (return 201 with the ECHEC state) or fix the comment.
- **m5** `src/fichiers/images-pdf.ts:56`: `pdfimages -png` converts embedded JPEG photos to PNG, which multiplies disk and CPU use per page and feeds the deferred "disk bomb" minor. `-all` (native format) followed by sharp would be lighter.
- **m6** `app/(impression)/dossiers/[id]/imprimer/page.tsx`: with an expired session, the print tab shows the generic 404 rather than redirecting to /connexion (see I2).

## Deferred minors — triage

Legend: **MERGE** = fix before merge · **PROD** = fix before opening to real agencies beyond the test phase · **WAIT** = can wait · **DONE** = already resolved later in the branch.

| Ledger line | Item | Verdict | Why |
|---|---|---|---|
| 32 (T1) | extra edge-case tests; vite ESM warning | WAIT | cosmetic |
| 33 (T2) | « 12, » rejected; 3+ decimals rounding | WAIT | gives a clear error; centimes rounded consistently |
| 35 (T3) | report miscount; `?schema=` vs DROP SCHEMA public | WAIT | test-only; the `_test` suffix guard still holds |
| 38 (T3) | DB URL guard duplicated | WAIT | duplication only |
| 41 (T4) | anyone can lock an agency for 15 min | WAIT (accepted ruling) | revisit with admin alerts in étape 3 |
| 43 (T4) | limiter eviction order; x-real-ip fallback; non-atomic lock | WAIT | README now requires the proxy to overwrite XFF/X-Real-IP; bounded |
| 46 (T5) | RFC5987 attr-char; StockageLocal ignores mime | WAIT | browsers tolerate it |
| 48 (T5) | 500 Mo extraction cap checked after pdfimages writes; S3 untested | PROD | authenticated only; pair with m5; S3 must be tested before `STOCKAGE=s3` |
| 52 (T6) | parse error mapped by message text; refs state | WAIT | refs state handled by sequential reads in T8 |
| 55 (T7) | ordrePiece gaps; `any` in test | WAIT | cosmetic |
| 59 (T8) | ECHEC shown during pending retry | DONE | T10 fix: the retry path sets EN_ATTENTE |
| 70-76 (T9) | reuseExistingServer; redundant guard; no pagination / `%` `_` wildcards; e2e gaps; logout failure; date click/touch hint | WAIT | pagination becomes PROD with m1 once agencies hold hundreds of dossiers |
| 80 M2 | depot as file / sent twice | WAIT | ignored safely |
| 80 M3 | bidi / surrogate in file names | WAIT | display only, within the same agency |
| 80 M4, M6 | orphan partial file; late step write | DONE | fixed in T10 round 1 |
| 80 M5 | cleanup failure leaves empty EN_ATTENTE dossier | MERGE via I1 | otherwise undeletable |
| 80 M7 | polling retries 401/404/500 forever silently | **MERGE** (with I2) | session revocation is routine with one shared login |
| 80 M8, M9 | EN_ATTENTE label; progress lost / no Relancer | DONE | folded into T11 |
| 80 M10-M13 | erreurExterne unused; e2e hygiene; RED skipped; no 413 route test | WAIT | test hygiene |
| 84 (T10) | backlog >15 min shows ECHEC while still queued | WAIT | relancer is harmless (singletonKey); revisit with the C1 timing fix |
| 85 (T10) | pg-boss expireInSeconds 600 vs 15 min staleness | **MERGE** | root cause of C1 (data loss, double AI cost) |
| 89 (T10) | Promise.race orphan; orphan EN_ATTENTE on crash; no inactivity timeout; edited migration | WAIT, except the orphan dossier → MERGE via I1 | the migration note matters only for old dev DBs |
| 98 M1 | invalid input dropped on blur | WAIT | visible: the value reverts |
| 98 M2 | état select saves on first arrow key (Windows) | WAIT | last value wins (sequenced) |
| 98 M4, M5, M12 | dépôt cannot be cleared; origin lost; blank line « Modifié », rooms not renamable | WAIT | UX polish |
| 98 M7 | delete line without confirmation | WAIT | behind a dropdown (2 clicks); add an undo later |
| 98 M8 | client photo check by extension | WAIT | the server checks magic bytes |
| 98 M9 | 50 Mo cap relies on Content-Length (chunked → unbounded `formData()`) | PROD | one authenticated client can OOM the shared app process; reuse the streaming cap from `recevoir-depot` |
| 98 M10, M11, M13 | a11y labels; Enter in dialog; aria-live summary | WAIT (before public launch) | accessibility |
| 98 M14 | missing tests | WAIT | cover them when touching the code |
| 98 M15 | no hint that the devis is not attached; no BE/ME legend | WAIT | UX polish |
| 102 (T11) | non-atomic lazy thumbnail; header `imposer` race; header replaces whole dossier | WAIT | narrow races; the thumbnail self-heals within 1 h |
| 110 (T12) | Chromium hardening; duplicated grouping and query; test gaps; Type 3 fonts | WAIT | strict CSP plus route filter limit the browser |
| 113 (T12) | no concurrency cap on photo sharp; tab >30 min; shared APP_SECRET with prefixes; prep timer | WAIT | signed, agency-only URLs |
| 116 (T12) | timeout kills a relaunched instance; prep abort; token TTL vs launch | WAIT | bounded (30 s < 60 s TTL) |
| 120 (T12b) | legal text duplicated; full Agence row loaded (not sent to the client); `api.ts` `!`; orphan logo; chunked upload; e2e/test hygiene; logo read errors | WAIT, except chunked upload → PROD (same as M9) | |
| 123 (T12b) | redirects bypass the filter (closed by CSP); wide characters overflow; emoji split | WAIT | |
| 128 (T13) | backup ignores SIGTERM; `.next/cache` layer; `typescript` at runtime (devOptional); `/api` rationale; unknown `/api` 404 without CSP; env docs (IA_EFFORT xhigh/max, IA_TESTS_REELS, PW_CHROMIUM, E2E_SMTP_PORT); localhost warning; HSTS includeSubDomains; e2e robustness; image built twice | WAIT; validate at first Docker build | the image was never built: the runtime `typescript` dependency must be checked at first deploy |
| 130 (T13) | `.tmp` left by failed dump; PDF viewer context; Docker never built; real-AI trial pending | PROD | the real-AI trial is also what will show whether C1's timing assumptions hold |

## Declined to judge

- Étape 2/3 features (courrier, partie 2, historique, admin space, postes limités, suspicious-login alerts, billing, 3-year retention): out of scope for étape 1 by the plan.
- Accepted rulings (agency lock-out DoS, per-email limit, A4 portrait, signed photo URLs valid 30 min, CSP `style-src 'unsafe-inline'`, hand-written shadcn): user or controller decisions, not re-litigated.
- Quality of real AI extraction: untestable without a key and real EDLs (README says so).
- Docker image build and runtime: no daemon here; reviewed statically only.
- Spec's rounded coefficients (16,66 / 85,7 / 14,29) versus the code's exact fractions (100/6, 600/7, 100/7): differences are under 0,05 point, and the exact form is the faithful reading of "mis à l'échelle de L".

## Assessment

**Ready to merge? With fixes.**

The cross-task seams (isolation, money, files, headers) are solid and every suite is green. However, C1 is a silent data-loss path: an analysis that runs longer than 10 min triggers a pg-boss retry that re-analyses a finished dossier and erases the agency's edits. The trigger is likely under the real model, which has not been tried yet. I1-I4 are cheap and directly affect the non-technical users this étape is for. Fix C1 together with deferred l.85, I1 (which also covers deferred M5 and the crash orphans), I2 together with deferred M7, I3 and I4, then merge. M9 (chunked uploads), the S3 test and the first Docker build and real-AI trial are tracked for production.
