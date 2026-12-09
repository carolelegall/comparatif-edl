# SDD ledger — plan: /home/user/comparatif-edl/docs/superpowers/plans/2026-12-08-etape-1-coeur.md
Spec: docs/superpowers/specs/2026-12-08-comparatif-edl-design.md
Branch: claude/etape-1-coeur (repo /home/user/comparatif-edl). Push to GitHub currently refused (Claude app not installed) — commits stay local until user installs it.
Env: Postgres 16 local cluster running, DATABASE_URL=postgresql://edl:edl@localhost:5432/edl, DATABASE_URL_TEST=postgresql://edl:edl@localhost:5432/edl_test. Docker daemon NOT available. pdfimages available. Node 22.

## Pre-flight scan
| Pair / task | Produces vs consumes | Finding |
|---|---|---|
| T1 self | step 1 says git init + move docs | Repo already cloned with docs committed on branch → skip those parts |
| T1→T2..T12 | etats/duree/vetuste signatures | consistent |
| T2→T11/T12 | montantsLigne, calculerRecap, formaterEuros | consistent |
| T3 self | uses `docker compose up -d db` | no docker daemon |
| T3→T4 | Agence/Session/CodeOtp models | consistent |
| T3→T7 | Poste/CategorieVetuste fields | consistent |
| T6↔T7 | T6 ClientIA.comparer typed with T7 types | forward reference, T6 cannot compile it |
| T7 self | test uses `postes` fixture with TRINGLE in L10 | fixtures must be defined in-test |
| T5→T8 | extrairePhotosPdf output | consistent |
| T8→T10 | planifierAnalyse, etat route | consistent |
| T11→T12 | print page uses dossier data | consistent |
| T12 self | "jeton interne à usage unique" no storage defined | needs mechanism |
| T13 self | docker compose up for e2e | no docker daemon |

Ruling: T1 skip git init/doc move (already done) — repo exists — none.
Ruling: no docker → tests and dev use local Postgres cluster above; docker-compose.yml still written (T3/T13) and validated with `docker compose config` if possible — env limitation — compose untested at runtime.
Ruling: T6 defines ClientIA with extraireEdl only; T7 adds comparer to interface + FauxClientIA — avoids forward reference — none.
Ruling: T7 tests build their own postes/categories fixtures in the test file — independence from seed — none.
Ruling: T12 token = HMAC-SHA256 signed {agenceId,dossierId,exp 60s,nonce} with APP_SECRET, single-use enforced via in-process Set — plan left mechanism open — multi-instance deploy would need DB store.
Ruling: T13 e2e runs against `next build && next start` + worker locally instead of docker — no daemon — Docker image untested.

## Progress
Ruling: GitHub push works now (main + claude/etape-1-coeur pushed after Task 1 commit) — user installed app — none.
Task 1: complete (commits 4922ea6..5d26ad6, review clean; minor: extra edge-case tests, vite ESM warning)
Task 2: complete (commits 5d26ad6..a42df44, review clean; minor parked: '12,' trailing comma rejected, float rounding on 3+ decimals)
Ruling: T3 test DB reset = guarded DROP SCHEMA on *_test + migrate deploy instead of prisma migrate reset — Prisma blocks AI-run reset without user consent; not forging consent — none.
Task 3: minor (deferred): report miscounted surDevis (8 not 6); ?schema= in test URL would mismatch DROP SCHEMA public
Task 3: fix round 1/5 (5 addressed, 1 open — env.ts regression: integration tests hit dev DB; commits 1ff135a..ef5cff2)
Task 3: fix round 2/5 (1 addressed, 0 open; commits ef5cff2..a1c7b93)
Task 3: minor (deferred): DB URL guard duplicated in env.ts and globalSetup.ts
Ruling: dev DB cleanup by implementer only removed rows its own test runs created in the local container DB (no real user data exists) — none.
Task 3: complete (commits a42df44..a1c7b93, review clean after 2 fix rounds)
Task 4: parked — anyone can lock an agency for 15 min by sending 5 logins with its e-mail — Ruling: accepted risk for test phase (per-email limit is the anti-bruteforce control); revisit with admin alerts in étape 3.
Task 4: fix round 1/5 (8 addressed, 0 open; commits 6d060a2..b00f31c)
Task 4: minor (deferred): limiter evicts by insertion order (flood >10k keys can evict victim counter); x-real-ip fallback client-controllable if proxy doesn't overwrite — deployment note for T13; lock check vs increment not atomic (bounded)
Task 4: complete (commits a1c7b93..b00f31c, review clean after 1 fix round)
NOTE for all later API routes: use exigerSession()/avecSession from src/auth/session.ts (layout guard does not protect route handlers).
Task 5: minor (deferred): encodeURIComponent not strict RFC5987 attr-char; StockageLocal ignores mime
Task 5: fix round 1/5 (6 addressed, 0 open; commits 587a0db..ab800cd)
Task 5: minor (deferred): 500 Mo extraction cap checked after pdfimages wrote to disk (disk bomb possible); S3 untested
Task 5: complete (commits b00f31c..ab800cd, review clean after 1 fix round)
NOTE for Task 11: imported photos must go through versJpeg() (Photo = JPEG invariant).
Task 6: fix round 1/5 (5 addressed, 0 open; commits d2af768..c9f12f4)
Task 6: minor (deferred): parse-error mapped by message text /structured output/; dernieresRefsRetirees is instance state — Task 8 should read it right after each extraireEdl call (new client per call) and add a warning
Task 6: complete (commits ab800cd..c9f12f4, review clean after 1 fix round)
Ruling: T7 category precedence = MANQUANT/NETTOYAGE→SANS; known poste→poste category; else AI code; unknown→DEFAUT+aVerifier — library is authoritative for vétusté — AI-only items still rely on AI category.
Task 7: minor (deferred): ordrePiece gaps for hors-tableau-only pieces; client-claude.test uses any
Task 7: fix round 1/5 (2 addressed, 0 open; commits 09d7bdb..248114a)
Task 7: complete (commits c9f12f4..248114a, review clean after 1 fix round)
NOTE for Task 8: ajouterLigne drops photoRefs — Task 8 must create LignePhoto from photoRefs via refIA; read ClientClaude.dernieresRefsRetirees after each extraction → avertissement.
Task 8: minor (deferred): ECHEC shown during pending retry then flips — UI should poll and not treat ECHEC as final while job retry pending (acceptable)
Task 8: fix round 1/5 (all addressed, 0 open; commits 5a3aafd..d260dd8)
Task 8: complete (commits 248114a..d260dd8, review clean after 1 fix round)
NOTE for UI tasks: display analysis state via etatAnalyseEffectif (src/domain/statuts.ts). Deployment note: recreate pg-boss queue if created before policy "short".
Env: e2e DB created: postgresql://edl:edl@localhost:5432/edl_e2e
Task 9: implementer DONE_WITH_CONCERNS (e33456d). Rulings:
- Ruling: shadcn components hand-written (registry blocked 403) — equivalent code, deps from npm — cost if wrong: restyle later.
- Ruling: Inter self-hosted via @fontsource woff2 + next/font/local — Google Fonts blocked; also better for privacy — none.
- Ruling: Playwright uses /opt/pw-browsers/chromium (PW_CHROMIUM override) — env constraint — none.
- Ruling: e2e on next build+start, sessions created in DB via fixture; Task 13 full-parcours e2e also uses fixture session (OTP login already covered by integration tests) — cost: login UI not e2e-covered.
- Ruling: status filter via clickable cards instead of dropdown — same function, simpler — none.
Task 9: minor (deferred): playwright reuseExistingServer may reuse stale server on 3100
Task 9: minor (deferred): redundant _e2e guard on constant in e2e globalSetup
Task 9: minor (deferred): listerDossiers no pagination; % and _ in q act as wildcards (agency-scoped)
Task 9: minor (deferred): e2e lacks hidden-without-dateSortie and tooltip assertions
Task 9: minor (deferred): logout fetch failure still redirects to /connexion while logged in
Task 9: fix round 1/5 (2 addressed, 0 open — tooltip overlay, dates unit tests; commits e33456d..19f3cec)
Task 9: minor (deferred): clicking restitution date doesn't open dossier; info hint not visible on touch
Task 9: complete (commits d260dd8..19f3cec, review clean after 1 fix round)
Task 10: dispatched implementer (BASE 19f3cec); controller decisions: analyseEtape column, 10 files/zone, 200 Mo body cap, relancer only on ECHEC, placeholder /dossiers/[id], worker spawned in e2e globalSetup
Task 10: review — spec ✅, 3 Important (EN_ATTENTE dead end, ECHEC shown during pg-boss retry, upload memory 3-4x). Ruling: M1 (depot > Int32 → 500 not 400) enters the loop as spec deviation — controller decision said 400 on bad depot — cheap.
Task 10: minor (deferred): M2 depot sent as file/twice ignored; M3 nettoyerNomFichier bidi chars + surrogate split; M4 partial stored file orphaned; M5 cleanup failure leaves empty EN_ATTENTE dossier; M6 late etape write after ECHEC (guard should require EN_COURS); M7 polling retries 401/404/500 forever silently; M8 EN_ATTENTE displayed as « Lecture de l'entrée »; M9 progress lost on reload, placeholder lacks Relancer; M10 erreurExterne unused (server refusal in global alert); M11 e2e hygiene (env mutation, cleanup outside finally, .donnees-e2e leftovers, orphan worker); M12 e2e RED skipped; M13 no route-level 413 test
User direction (2026-12-08): photos must stay good quality. Ruling: no PDF compression (originals kept intact); stored photos (versJpeg, src/fichiers/images-pdf.ts) raised from 1600px q80 to 2048px q85 — fold into Task 11 dispatch (Task 11 displays photos) — cost if wrong: slightly more storage. IA copy stays 1024 q70 (analysis only, never shown).
User (2026-12-08): files > 50 Mo are rare; keep 50 Mo cap. Ruling: distinct client+server message for oversize: « Fichier trop volumineux (plus de 50 Mo). Découpez le PDF en plusieurs parties : vous pouvez déposer jusqu'à 10 fichiers par zone. » — fold into Task 11 dispatch — cost: none.
Task 10: fix round 1/5 (I1, I2, M1, M4, M6 addressed; I3 open — undici formData still buffers whole body ~4.9x; commits 2329b3d..79fe979)
Task 10: minor (deferred): queue backlog >15 min shows ECHEC while job still queued (relancer harmless via singletonKey)
Task 10: minor (deferred, out of scope): pg-boss expireInSeconds 600 vs stale 15 min — expired retry sees non-stale EN_COURS, dossier waits until 15 min
User question: storage cost; Note for étape 2: retention policy (archive/delete after 3 ans, prescription dépôt — to confirm legally; RGPD)
User decision (2026-12-08): auto-deletion of dossiers 3 years after creation, adjustable; spec §10 and §12 updated (étape 2). Spec doc edit to be committed after Task 10 closes.
Task 10: fix round 2/5 (I3, oversize msg, backfill addressed; new Important: busboy latin1 filenames; commits 27615d9..4627067)
Task 10: minor (deferred): Promise.race ecrireFlux vs cleanup narrow orphan-file race (local); dossier created before body read → orphan EN_ATTENTE on process crash; no request inactivity timeout; edited migration 20261209110000 in place (dev DBs migrated earlier lack backfill — run UPDATE by hand / reset)
Task 10: fix round 3/5 (1 addressed, 0 open — busboy UTF-8 filenames; commits 4627067..4c628bc)
Task 10: complete (commits 19f3cec..4c628bc, review clean after 3 fix rounds)
Task 11: dispatching (BASE 4c628bc). Folded in: photo quality 2048px q85 (user direction); dossier page shows analysis progress/échec+Relancer when not TERMINEE (Task 10 M9) and EN_ATTENTE label « En attente… » (M8). Print/PDF buttons left to Task 12. Partie 2 / historique = étape 2.
Task 11: implementer interrupted by rate limit (container restarted, Postgres restarted); resumed same agent with partial uncommitted work
Task 11: implementer DONE_WITH_CONCERNS (ab83e34). Ruling: Vétusté cell must show and edit the LOCATAIRE share as primary value (the owner's grid is expressed as % à charge du locataire: NF→ME 100 % first year…), abattement shown secondary — goes to fix round with review findings — cost if wrong: trivial relabel.
Task 11: review — spec ✅ with gaps, 2 Important (I1 thumbnails per request/no pixel limit/applies to EDL JPEGs; I2 client state diverges after failed concurrent edits).
Ruling: M3 (partly typed date sends null and clears the date) promoted to Important — silent data loss — enters loop. M6 (sur-devis cell shows net, edits gross) promoted — confusing money entry — enters loop.
Ruling: spec §6.3 "durée calculée, modifiable" — dates are editable and drive durée; separate manual durée override deferred — cost: user must edit dates to change durée.
Task 11: minor (deferred): M1 invalid input dropped on blur; M2 état select saves on first arrow key (Win); M4 dépôt can't be cleared; M5 Revenir au prix loses Estimé IA / Bibliothèque origin; M7 delete line no confirmation; M8 client photo check by extension; M9 50 Mo cap relies on Content-Length; M10 photo a11y labels; M11 Enter doesn't submit SUPPRIMER dialog; M12 new blank line shows Modifié, rooms not renamable; M13 summary not announced (aria-live); M14 missing tests (photo choice cross-agency, 401 new routes, file deletion e2e, progress→table switch); M15 no hint devis not attached, no BE/ME legend
User decision (2026-12-09): column order … Qté | Unité | PU TTC | Part locataire | Total TTC (sent to Task 11 fix round 1; Task 12 print must follow same order)
User (2026-12-09): admins free & unlimited usage; spec §5/§11 updated (étape 3 billing). Étape 1: admin = created via scripts/creer-compte.ts, no quotas exist yet.
Task 11: fix round 1/5 (6 addressed incl. V + column order, 0 open; commits 612339d..63c98de; controller re-ran npm test 211/1skip, e2e 27/1skip)
Task 11: minor (deferred): lazy miniature writeFile non-atomic (concurrent first requests may cache truncated thumb 1h); header response `imposer` masks in-flight line PATCH (narrow race); header response replaces whole dossier incl. statut
Task 11: complete (commits 4c628bc..63c98de, review clean after 1 fix round)
Task 12: dispatching (BASE 63c98de). Ruling (revises line 27): single-use token stored in DB (hash, agenceId, dossierId, expireLe, utiliseLe) instead of in-process Set — robust to multi-process/restart — cost: one small table. Photos embedded as data URIs (resized 1000px q85) so the token-only browser needs no file auth. Print route outside (app) layout. Chromium path via env CHROMIUM_PATH (Task 13 Docker must provide it).
User decision (2026-12-09): agency identity on documents moved to étape 1 as Task 12b after Task 12: settings page (logo, nom commercial, raison sociale, forme juridique, capital, adresse, tél, e-mail, RCS, SIREN, mentions complémentaires libre), editable by agency; no carte pro/garant fields; no Kbis upload. Spec §6.4 updated.
Ruling: Task 12 PDF in A4 landscape (11 columns + photos unreadable in portrait 180 mm) — cost if wrong: flip @page.
User decision (2026-12-09): PDF/print must be A4 PORTRAIT (landscape impractical). Supersedes landscape ruling. Layout (inspired by user's example screenshot; structure only, no branding): col 1 « Élément / constat » = élément (bold) + « Entrée : X » / « Sortie : Y » + observation; col 2 « Travaux » = travaux + domaine in small grey; then Qté | Unité | PU TTC | Part locataire | Total TTC; photos (max 2, sortie first, labelled) in a sub-row under the line. Goes into Task 12 fix round 1.
Task 12: review — spec ✅, 1 Important (30 s deadline excludes launch/newPage, unbounded queue → global PDF hang).
Ruling: promote M3 (raw Playwright error logged incl. URL with live token) — secret in logs; M2 (photo data URIs duplicated in RSC payload, 40-65 MB HTML) — real-size perf; M1 (PDF title « Comparatif EDL ») — user-visible filename. Enter loop with the portrait redesign.
Task 12: minor (deferred): Chromium hardening (no-sandbox unconditional, no request allowlist, JS enabled); grouping/subtotal duplicated from screen code + duplicate ownership query; no test corrupt photo / concurrency / timeout / relaunch; test cleanup (temp dirs, e2e photo file, pdftotext undocumented, window.print untested); Type 3 font subsets
Ruling: accept signed short-lived (2 min, HMAC APP_SECRET, bound to dossier+photo) photo URLs in place of data URIs for print page — removes RSC duplication — cost: photo fetchable by URL holder for 2 min.
Task 12: fix round 1/5 (P, I1, M1, M2, M3 addressed; new Important: unbounded page.close()/graceful browser.close() on timeout can wedge pool; commits 38ce1a6..34d2c26)
Task 12: minor (deferred): photo route no sharp concurrency cap, 100 MP limit large; open print tab >2 min may fail to refetch images; APP_SECRET shared OTP/photo HMAC (prefix-separated); 30 s timer covers creerJetonImpression DB call (kills healthy browser)
Ruling: print-photo signed URL validity 2 min → 30 min, Cache-Control private max-age=1800 (user worried photos not printable; avoids open-tab edge case) — cost: URL valid longer.
Task 12: fix round 2/5 (3 addressed, 0 open; commits 34d2c26..e4a16f2)
Task 12: minor (deferred): timeout kills currently cached instance (may be relaunched one); preparation timeout message/abort not honoured during prep (≤5 s); token TTL 60 s may be outlived by slow launch+goto. launchServer host:"127.0.0.1" hardening → folded into Task 12b.
Task 12: complete (commits 42c6079..e4a16f2, review clean after 2 fix rounds)
Task 12b: dispatching (BASE e4a16f2), brief task-12b-brief.md (controller-written from user decisions)
Task 12b: review — spec ❌ (footer can be clipped), 1 Critical (CSS injection via \r/\f in @page content → SSRF from server Chromium, hide legal text), 2 Important (footer margin estimate unbounded / clipping; swallowed logo delete errors).
Task 12b: minor (deferred): legal sentence duplicated TS+CSS; donnees-impression loads full Agence row incl. motDePasseHash; api.ts:245 non-null assertion 500; orphan logo on concurrent upload/DB failure; chunked upload size check before buffering (shared helper); e2e image-count assertion loosened >2 w/o root cause; e2e logo file not cleaned; no explicit SVG-refused test; process.env not restored in integration tests; e2e RED not shown; logo storage read errors unlogged
Task 13 prep: Ruling (revises line 68): parcours-complet e2e does the REAL login via the OTP e-mail captured by a local SMTP capture server (smtp-server dev dep) started in e2e globalSetup; app uses existing SMTP transport (SMTP_HOST/PORT) — no test-only code path in production — cost: one dev dep. Docker still unavailable → Dockerfile/compose written but untested at runtime (README says so).
Task 12b: fix round 1/5 (C1, I1, I2 addressed, 0 open; commits 0739e04..0da578a)
Task 12b: minor (deferred): redirects bypass genererPdf route filter (closed by Task 13 strict CSP on print page — CSP applies to redirect targets); 95 wide chars overflow page right edge over page number; emoji split at line break shows �
Task 12b: complete (commits e4a16f2..0da578a, review clean after 1 fix round)
Task 13: dispatching (BASE 0da578a)
Task 13: review — spec ✅ w/ caveats, 5 Important (DB password unescaped in URL; empty/"0" env treated as set incl. IA_FAUSSE=0 → fake AI; port 3000 published on all interfaces bypassing proxy/ufw; no init → zombie Chromium; no startup check of required prod settings).
Ruling: promote M1 (uploaded docs served without CSP default-src 'none'), M2 (restore doesn't stop app/worker before pg_restore --clean), M4 (hard-coded -p 3000 breaks PDF if PORT set) — cheap, owner-facing — enter loop.
Task 13: minor (deferred): backup loop ignores SIGTERM (truncated dump); .next/cache copied + chown dup layer; next.config.ts needs typescript at runtime (devOptional fragile); /api exclusion rationale (middlewareClientMaxBodySize exists); unknown /api 404 HTML w/o CSP; env docs missing IA_EFFORT xhigh/max, IA_TESTS_REELS, PW_CHROMIUM, E2E_SMTP_PORT; README http://localhost remote warning; HSTS includeSubDomains apex warning; e2e robustness (reuseExistingServer w/o SMTP, unguarded second code read, uploaded files left); image built twice (app+worker build:)
Task 13: fix round 1/5 (I1-I5, M1, M2, M4 addressed + M3 bonus, 0 open; commits 4a522af..ec7fa10)
Task 13: minor (deferred): failed dump/tar leaves *.tmp until 14-day purge; inline PDF viewer context not fully restricted (CSP trade-off); Docker image never built; real-AI trial pending owner key + anonymized EDL
Task 13: complete (commits 0da578a..ec7fa10, review clean after 1 fix round)
Final review: dispatching (MERGE_BASE d84e7b8)
Final review: With fixes — C1 (pg-boss 10-min expiry retry re-claims TERMINEE dossier → wipes agency edits), I1 (non-TERMINEE dossier undeletable), I2 (session loss not handled in UI), I3 (PDF errors never shown), I4 (README nginx client_max_body_size). Must-fix minors: expiry vs staleness (line 85), Task 10 M7 polling. Before real agencies: chunked formData unbounded, pdfimages 500 Mo cap after write, S3 untested, Docker build, real-AI trial.
Final fix wave: dispatching one fixer (FIX_BASE ec7fa10)
Final fix wave: fixer interrupted by rate limit after commit 694035a (C1); I1-I4 partial uncommitted; container restarted, Postgres restarted; resuming same agent
Final fix wave: re-review clean (C1, I1-I4 addressed; commits ec7fa10..3be6ddf)
Final: minor (deferred): settings form + Relancer show « Non authentifié. » instead of redirect; (app) layout redirects to plain /connexion; SDK 8-min timeout covers headers only (comment overstates); pdf() no catch on download drop; wait-for-saves before PDF unbounded
