import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, test } from "vitest";
import { prisma } from "@/src/db";
import { inscrire } from "@/src/auth/inscription";
import { reinitialiserLimiteurs } from "@/src/auth/limiteur";
import { mailsEnvoyes, viderMails } from "@/src/mail/envoyer";
import { ANALYSES_ESSAI, analysePermise, etatEssai } from "@/src/agence/essai";

beforeEach(() => {
  viderMails();
  reinitialiserLimiteurs();
});

describe("inscription en ligne", () => {
  test("crée un compte en essai et envoie le lien pour choisir son mot de passe", async () => {
    const email = `${randomUUID()}@test.fr`;
    expect(await inscrire("  Cabinet   Martin ", email.toUpperCase(), "10.2.0.1")).toEqual({ ok: true });
    const a = await prisma.agence.findUniqueOrThrow({ where: { email } });
    expect(a).toMatchObject({ nom: "Cabinet Martin", essai: true, analysesReussies: 0, administrateur: false });
    expect(mailsEnvoyes()).toHaveLength(1);
    expect(mailsEnvoyes()[0].texte).toContain("/reinitialisation?jeton=");
  });
  test("adresse déjà inscrite : même réponse, aucun compte ni e-mail en plus", async () => {
    const email = `${randomUUID()}@test.fr`;
    await inscrire("A", email, null).catch(() => {});
    await inscrire("Premier", email, "10.2.0.2");
    viderMails();
    expect(await inscrire("Second", email, "10.2.0.3")).toEqual({ ok: true });
    expect(mailsEnvoyes()).toHaveLength(0);
    expect(await prisma.agence.count({ where: { email } })).toBe(1);
  });
  test("refuse une adresse invalide et limite les demandes par IP", async () => {
    expect(await inscrire("Nom", "pas-une-adresse", null)).toEqual({ ok: false, raison: "INVALIDE" });
    for (let i = 0; i < 5; i++) await inscrire("Nom", `${randomUUID()}@test.fr`, "10.2.0.9");
    expect(await inscrire("Nom", `${randomUUID()}@test.fr`, "10.2.0.9")).toEqual({ ok: false, raison: "LIMITE" });
  });
});

describe("essai gratuit", () => {
  const agence = (essai: boolean, analysesReussies = 0) =>
    prisma.agence.create({ data: { nom: "E", email: `${randomUUID()}@test.fr`, motDePasseHash: "x", essai, analysesReussies } });
  const dossier = (agenceId: string, analyse: "EN_ATTENTE" | "EN_COURS" | "ECHEC" | "TERMINEE") =>
    prisma.dossier.create({ data: { agenceId, analyse } });

  test("analyses restantes, puis blocage ; les analyses en cours comptent, pas celles en échec", async () => {
    const a = await agence(true, ANALYSES_ESSAI - 2);
    expect(await etatEssai(a.id)).toEqual({ essai: true, utilisees: 3, restantes: 2 });
    await dossier(a.id, "ECHEC");
    expect(await analysePermise(a.id)).toBe(true);
    const enCours = await dossier(a.id, "EN_COURS");
    expect(await analysePermise(a.id)).toBe(true);
    await dossier(a.id, "EN_ATTENTE");
    expect(await analysePermise(a.id)).toBe(false);
    expect(await analysePermise(a.id, enCours.id)).toBe(true); // relance du même dossier
    await prisma.agence.update({ where: { id: a.id }, data: { analysesReussies: ANALYSES_ESSAI } });
    expect(await etatEssai(a.id)).toMatchObject({ restantes: 0 });
  });
  test("compte abonné : jamais bloqué", async () => {
    const a = await agence(false, 500);
    expect(await etatEssai(a.id)).toEqual({ essai: false });
    expect(await analysePermise(a.id)).toBe(true);
  });
});

describe("interrupteur de l'inscription", () => {
  const demande = () =>
    new NextRequest("http://x/api/auth/inscription", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ nom: "Test", email: `${randomUUID()}@test.fr`, cgu: true }),
    });
  test("fermée par défaut, ouverte avec INSCRIPTION_OUVERTE=1", async () => {
    const { POST } = await import("@/app/api/auth/inscription/route");
    const avant = process.env.INSCRIPTION_OUVERTE;
    try {
      delete process.env.INSCRIPTION_OUVERTE;
      expect((await POST(demande())).status).toBe(404);
      process.env.INSCRIPTION_OUVERTE = "1";
      expect((await POST(demande())).status).toBe(200);
    } finally {
      if (avant === undefined) delete process.env.INSCRIPTION_OUVERTE; else process.env.INSCRIPTION_OUVERTE = avant;
    }
  });
});
