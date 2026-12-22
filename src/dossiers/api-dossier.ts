import { z } from "zod";
import { prisma } from "@/src/db";
import { basculerValidation } from "@/src/domain/statuts";
import { ErreurRequete, lireJson, montant, repondre, texteObligatoire, texteOptionnel } from "./api";
import { ajouterAutreRetenue, majDossier, NonTrouve, supprimerAutreRetenue } from "./depot";
import { modifierEntete } from "./edition";
import { archiver, mettreALaCorbeille, restaurer, supprimerDefinitivement } from "./corbeille";

const MSG_DATE = "Date invalide : utilisez le format jj/mm/aaaa.";

/** « AAAA-MM-JJ » d'un jour qui existe (le 31 février est refusé) → minuit UTC. */
const date = z
  .string({ error: MSG_DATE })
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s && d.getUTCFullYear() >= 1900;
  }, MSG_DATE)
  .transform((s) => new Date(`${s}T00:00:00Z`));

const entete = z
  .strictObject({
    adresseLogement: texteOptionnel(300),
    locataireNom: texteOptionnel(200),
    proprietaireNom: texteOptionnel(200),
    nom: texteOptionnel(120),
    nouvelleAdresse: texteOptionnel(300),
    dateEntree: date.nullable(),
    dateSortie: date.nullable(),
    depot: montant.nullable(),
  })
  .partial()
  .refine((m) => Object.values(m).some((v) => v !== undefined), "Aucune modification demandée.");

export const patcherDossier = (agenceId: string, id: string, req: Request) =>
  repondre(async () => modifierEntete(agenceId, id, await lireJson(req, entete)));

/** « Supprimer » met le dossier à la corbeille (récupérable 30 jours). */
export const supprimerDossierApi = (agenceId: string, id: string) =>
  repondre(async () => {
    await mettreALaCorbeille(agenceId, id);
    return { ok: true };
  });

export const supprimerDefinitivementApi = (agenceId: string, id: string) =>
  repondre(async () => {
    await supprimerDefinitivement(agenceId, id);
    return { ok: true };
  });

export const restaurerApi = (agenceId: string, id: string) =>
  repondre(async () => {
    await restaurer(agenceId, id);
    return { ok: true };
  });

const corpsArchive = z.strictObject({ archive: z.boolean() });
export const archiverApi = (agenceId: string, id: string, req: Request) =>
  repondre(async () => {
    await archiver(agenceId, id, (await lireJson(req, corpsArchive)).archive);
    return { ok: true };
  });

const retenue = z.strictObject({
  libelle: texteObligatoire(200),
  montant: montant.refine((c) => c > 0, "Montant invalide : il doit être supérieur à 0."),
});

export const ajouterRetenueApi = (agenceId: string, dossierId: string, req: Request) =>
  repondre(async () => {
    const { libelle, montant: centimes } = await lireJson(req, retenue);
    const r = await ajouterAutreRetenue(agenceId, dossierId, { libelle, montantCentimes: centimes });
    return { retenue: { id: r.id, libelle: r.libelle, montantCentimes: r.montantCentimes } };
  });

export const supprimerRetenueApi = (agenceId: string, dossierId: string, req: Request) =>
  repondre(async () => {
    const id = new URL(req.url).searchParams.get("retenueId");
    if (!id) throw new ErreurRequete(400, "Retenue non précisée.");
    const r = await prisma.autreRetenue.findFirst({ where: { id, dossierId, dossier: { agenceId } }, select: { id: true } });
    if (!r) throw new NonTrouve("Retenue introuvable");
    await supprimerAutreRetenue(agenceId, id);
    return { ok: true };
  });

/** Valider ↔ repasser en cours. Possible seulement une fois l'analyse terminée. */
export const basculerValidationApi = (agenceId: string, dossierId: string) =>
  repondre(async () => {
    const d = await prisma.dossier.findFirst({ where: { id: dossierId, agenceId }, select: { statut: true, analyse: true } });
    if (!d) throw new NonTrouve("Dossier introuvable");
    if (d.analyse !== "TERMINEE") throw new ErreurRequete(409, "L'analyse n'est pas terminée.");
    const maj = await majDossier(agenceId, dossierId, { statut: basculerValidation(d.statut) });
    return { statut: maj.statut };
  });
