import Busboy from "busboy";
import { Readable, Transform, type TransformCallback } from "node:stream";
import { OCTETS_SIGNATURE, TAILLE_MAX_OCTETS, typeDepuisSignature, type MimeAccepte } from "@/src/fichiers/verifier";

export const TAILLE_MAX_CORPS_OCTETS = 200 * 1024 * 1024;
export const MAX_FICHIERS_PAR_ZONE = 10;
export const MSG_FORMAT = "Format non accepté : PDF, JPEG ou PNG, 50 Mo maximum";
export const MSG_TROP_GROS =
  "Fichier trop volumineux (plus de 50 Mo). Découpez le PDF en plusieurs parties : vous pouvez déposer jusqu'à 10 fichiers par zone.";
export const MSG_CORPS_TROP_GROS = "L'envoi est trop volumineux : 200 Mo maximum au total.";

/** Refus de la demande, avec le statut HTTP et le message destiné à l'utilisateur. */
export class ErreurDepot extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ErreurDepot";
  }
}

export type TypeZone = "ENTREE" | "SORTIE";
const ZONES: Record<string, TypeZone> = { entree: "ENTREE", sortie: "SORTIE" };

/** Compte les octets d'un fichier, borne sa taille et reconnaît son type d'après les premiers octets. */
class ControleFichier extends Transform {
  taille = 0;
  private tete: Buffer[] = [];
  private verifie = false;
  readonly mime: Promise<MimeAccepte>;
  private resoudre!: (m: MimeAccepte) => void;
  private rejeter!: (e: Error) => void;

  constructor(private readonly limite: number) {
    super();
    this.mime = new Promise((res, rej) => {
      this.resoudre = res;
      this.rejeter = rej;
    });
    this.mime.catch(() => {}); // l'erreur est aussi transmise par le flux
  }

  /** Un fichier détruit avant que son type soit connu ne doit pas laisser sa tâche en attente. */
  _destroy(err: Error | null, cb: (e?: Error | null) => void) {
    this.rejeter(err ?? new Error("Flux interrompu"));
    cb(err);
  }

  private echec(e: ErreurDepot, cb: TransformCallback) {
    this.rejeter(e);
    cb(e);
  }

  private verifier(cb: TransformCallback): boolean {
    const tete = Buffer.concat(this.tete);
    const mime = typeDepuisSignature(tete);
    if (!mime) {
      this.echec(new ErreurDepot(400, MSG_FORMAT), cb);
      return false;
    }
    this.verifie = true;
    this.tete = [];
    this.resoudre(mime);
    this.push(tete);
    return true;
  }

  _transform(morceau: Buffer, _enc: BufferEncoding, cb: TransformCallback) {
    this.taille += morceau.length;
    if (this.taille > this.limite) return this.echec(new ErreurDepot(400, MSG_TROP_GROS), cb);
    if (this.verifie) return cb(null, morceau);
    this.tete.push(morceau);
    if (this.tete.reduce((n, m) => n + m.length, 0) < OCTETS_SIGNATURE) return cb();
    if (this.verifier(cb)) cb();
  }

  _flush(cb: TransformCallback) {
    if (!this.verifie && !this.verifier(cb)) return;
    cb();
  }
}

/** Compte les octets reçus et coupe l'envoi au-delà de la limite. */
class CompteurCorps extends Transform {
  private total = 0;
  constructor(private readonly limite: number) {
    super();
  }
  _transform(morceau: Buffer, _enc: BufferEncoding, cb: TransformCallback) {
    this.total += morceau.length;
    if (this.total > this.limite) return cb(new ErreurDepot(413, MSG_CORPS_TROP_GROS));
    cb(null, morceau);
  }
}

export type FichierRecu = { type: TypeZone; nom: string; mime: MimeAccepte; taille: number; cle: string };

export type OptionsReception = {
  /** Clé de stockage d'un fichier (enregistrée par l'appelant avant l'écriture, pour le nettoyage). */
  nouvelleCle: (mime: MimeAccepte) => string;
  ecrireFlux: (cle: string, flux: Readable, mime: MimeAccepte) => Promise<void>;
  /** Appelé après l'écriture complète d'un fichier. */
  fichierRecu: (f: FichierRecu) => Promise<void>;
  limiteCorps?: number;
  limiteFichier?: number;
  maxParZone?: number;
};

/**
 * Reçoit le multipart en flux : chaque fichier est contrôlé (taille, type) puis écrit au fil de l'eau,
 * la mémoire reste de l'ordre d'un morceau. Au premier refus ou à la première erreur, la lecture est
 * interrompue (le reste du corps n'est pas lu) et l'erreur est levée une fois les écritures en cours terminées.
 */
export async function recevoirDepot(
  corps: ReadableStream<Uint8Array>,
  contentType: string,
  o: OptionsReception,
): Promise<{ depot: string | null; nb: Record<TypeZone, number> }> {
  const limiteFichier = o.limiteFichier ?? TAILLE_MAX_OCTETS;
  const maxParZone = o.maxParZone ?? MAX_FICHIERS_PAR_ZONE;
  const nb: Record<TypeZone, number> = { ENTREE: 0, SORTIE: 0 };
  let depot: string | null = null;

  let bb: Busboy.Busboy;
  try {
    bb = Busboy({ headers: { "content-type": contentType }, defParamCharset: "utf8", limits: { fields: 10, parts: 2 * maxParZone + 10, fieldSize: 1024 } });
  } catch {
    throw new ErreurDepot(400, "Envoi illisible.");
  }
  const entree = Readable.fromWeb(corps as import("node:stream/web").ReadableStream<Uint8Array>);
  const compteur = new CompteurCorps(o.limiteCorps ?? TAILLE_MAX_CORPS_OCTETS);
  const taches: Promise<unknown>[] = [];
  const actifs = new Set<ControleFichier>();
  let erreur: Error | undefined;
  let fin!: (e?: Error) => void;
  const termine = new Promise<void>((res, rej) => (fin = (e) => (e ? rej(e) : res())));

  // Au premier refus on cesse d'analyser et d'écrire, mais le reste du corps est lu et jeté (au plus jusqu'à la
  // limite du corps) : couper net la connexion empêcherait certains clients de lire la réponse.
  const echec = (e: Error) => {
    if (erreur) return;
    erreur = e;
    compteur.unpipe(bb);
    compteur.resume();
    if (e instanceof ErreurDepot && e.status === 413) entree.destroy();
    for (const c of actifs) c.destroy(e);
    fin(e);
  };

  entree.on("error", echec);
  compteur.on("error", (e) => {
    echec(e);
    entree.destroy(); // dépassement de la limite : on ne lit plus rien
  });
  bb.on("error", () => echec(new ErreurDepot(400, "Envoi illisible.")));
  bb.on("partsLimit", () => echec(new ErreurDepot(400, "Envoi non valide.")));
  bb.on("fieldsLimit", () => echec(new ErreurDepot(400, "Envoi non valide.")));
  bb.on("close", () => fin());

  bb.on("field", (nom, valeur, info) => {
    if (erreur) return;
    if (nom !== "depot" || depot !== null || info.valueTruncated) return echec(new ErreurDepot(400, "Envoi non valide."));
    depot = valeur;
  });

  bb.on("file", (champ, flux, info) => {
    if (erreur) return void flux.resume(); // refus déjà prononcé : on ignore la suite
    const type = ZONES[champ];
    if (!type) {
      flux.resume();
      return echec(new ErreurDepot(400, "Envoi non valide."));
    }
    if (++nb[type] > maxParZone) {
      flux.resume();
      return echec(new ErreurDepot(400, `${maxParZone} fichiers maximum par zone.`));
    }
    const controle = new ControleFichier(limiteFichier);
    actifs.add(controle);
    flux.on("error", echec);
    controle.on("error", echec);
    flux.pipe(controle);
    const nom = info.filename ?? "";
    taches.push(
      (async () => {
        const mime = await controle.mime;
        const cle = o.nouvelleCle(mime);
        // Si le flux est détruit pendant qu'on prépare l'écriture, pipeline() pourrait ne jamais rendre la main.
        const interrompu = new Promise<never>((_, rej) => {
          const coupe = () => rej(erreur ?? new Error("Flux interrompu"));
          if (controle.destroyed) coupe();
          else controle.once("close", () => controle.readableEnded || coupe());
        });
        interrompu.catch(() => {});
        await Promise.race([o.ecrireFlux(cle, controle, mime), interrompu]);
        await o.fichierRecu({ type, nom, mime, taille: controle.taille, cle });
      })().catch((e) => echec(e as Error)),
    );
  });

  entree.pipe(compteur).pipe(bb);
  try {
    await termine;
    await Promise.all(taches);
    if (erreur) throw erreur;
  } catch (e) {
    await Promise.allSettled(taches); // les écritures interrompues se terminent avant le nettoyage de l'appelant
    throw e;
  }
  return { depot, nb };
}
