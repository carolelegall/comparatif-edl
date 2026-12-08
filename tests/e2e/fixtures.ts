import { test as base, expect } from "@playwright/test";
import type { Analyse, Statut } from "@prisma/client";
import { prisma } from "@/src/db";
import { COOKIE_SESSION, creerSession } from "@/src/auth/session";

export type DossierSemis = {
  adresseLogement: string;
  locataireNom: string;
  statut?: Statut;
  analyse?: Analyse;
  dateSortie?: Date | null;
  analyseDebutLe?: Date | null;
};

export type AgenceDeTest = {
  id: string;
  nom: string;
  /** Crée un dossier pour cette agence. */
  semer: (d: DossierSemis) => Promise<{ id: string }>;
};

let compteur = 0;

/**
 * Fixture `agence` : crée une agence + une session en base, pose le cookie `session`
 * sur le contexte du navigateur (page déjà connectée), expose `semer` pour ajouter des dossiers.
 */
export const test = base.extend<{ agence: AgenceDeTest }>({
  agence: async ({ context, baseURL }, fournir) => {
    const n = ++compteur;
    const nom = `Agence Test ${n}`;
    const agence = await prisma.agence.create({
      data: { nom, email: `agence-${Date.now()}-${n}@example.test`, motDePasseHash: "non-utilisé" },
    });
    const jeton = await creerSession(agence.id, null, "playwright");
    await context.addCookies([{ name: COOKIE_SESSION, value: jeton, url: baseURL! }]);
    await fournir({
      id: agence.id,
      nom,
      semer: (d) =>
        prisma.dossier.create({
          data: { statut: "A_TRAITER", analyse: "TERMINEE", ...d, agenceId: agence.id },
          select: { id: true },
        }),
    });
    await prisma.agence.delete({ where: { id: agence.id } });
  },
});

export { expect };
