/**
 * Navigateur partagé et bornes de la génération de PDF : au plus `simultanees` rendus à la fois, une file d'attente
 * plafonnée (en nombre et en durée), un délai global par rendu (lancement + page + rendu) et l'annulation par la
 * requête. Un navigateur qui ne répond plus est tué et relancé au rendu suivant : il ne bloque jamais les autres.
 */

export class ErreurIndisponible extends Error {
  constructor() {
    super("Le PDF est momentanément indisponible, réessayez dans un instant.");
    this.name = "ErreurIndisponible";
  }
}
export class ErreurDelai extends Error {
  constructor(ms: number) {
    super(`La génération du PDF a dépassé ${Math.round(ms / 1000)} s.`);
    this.name = "ErreurDelai";
  }
}
export class ErreurAnnulee extends Error {
  constructor() {
    super("Génération du PDF annulée.");
    this.name = "ErreurAnnulee";
  }
}

/** `tuer` arrête le processus du navigateur sans lui parler (SIGKILL) : un navigateur bloqué ne répondrait pas à une fermeture normale. */
export type NavigateurPool<P> = { nouvellePage(): Promise<P>; tuer(): void; surDeconnexion(rappel: () => void): void };
export type OptionsPool<P> = {
  lancer: () => Promise<NavigateurPool<P>>;
  simultanees?: number;
  delaiMs?: number;
  /** Nombre maximal de rendus en attente d'une place. */
  fileMax?: number;
  /** Durée maximale d'attente d'une place. */
  attenteMaxMs?: number;
  /** Durée maximale de la préparation (hors navigateur : base de données), qui ne tue pas le navigateur. */
  preparationMaxMs?: number;
};

export function creerPool<P extends { close(): Promise<unknown> }>(options: OptionsPool<P>) {
  const { lancer, simultanees = 2, delaiMs = 30_000, fileMax = 10, attenteMaxMs = 20_000, preparationMaxMs = 5_000 } = options;
  let navigateur: Promise<NavigateurPool<P>> | null = null;
  let actives = 0;
  const attente: { reveiller: () => void }[] = [];

  function obtenirNavigateur(): Promise<NavigateurPool<P>> {
    if (navigateur) return navigateur;
    const lancement: Promise<NavigateurPool<P>> = lancer().then(
      (n) => {
        if (navigateur !== lancement) n.tuer(); // lancement abandonné entre-temps (délai dépassé)
        else n.surDeconnexion(() => { if (navigateur === lancement) navigateur = null; });
        return n;
      },
      (e) => {
        if (navigateur === lancement) navigateur = null;
        throw e;
      },
    );
    navigateur = lancement;
    return lancement;
  }

  /** Oublie le navigateur et le tue ; le prochain rendu en relance un. */
  function abandonnerNavigateur(): void {
    const courant = navigateur;
    navigateur = null;
    void courant?.then((n) => n.tuer()).catch(() => undefined);
  }

  function acquerir(signal?: AbortSignal): Promise<void> {
    if (signal?.aborted) return Promise.reject(new ErreurAnnulee());
    if (actives < simultanees) {
      actives++;
      return Promise.resolve();
    }
    if (attente.length >= fileMax) return Promise.reject(new ErreurIndisponible());
    return new Promise<void>((resolve, reject) => {
      const entree = {
        reveiller: () => {
          clearTimeout(minuteur);
          signal?.removeEventListener("abort", surAnnulation);
          resolve(); // la place est transmise par `liberer`
        },
      };
      const sortir = (e: Error) => {
        const i = attente.indexOf(entree);
        if (i >= 0) attente.splice(i, 1);
        clearTimeout(minuteur);
        signal?.removeEventListener("abort", surAnnulation);
        reject(e);
      };
      const minuteur = setTimeout(() => sortir(new ErreurIndisponible()), attenteMaxMs);
      const surAnnulation = () => sortir(new ErreurAnnulee());
      signal?.addEventListener("abort", surAnnulation, { once: true });
      attente.push(entree);
    });
  }

  function liberer(): void {
    const suivant = attente.shift();
    if (suivant) suivant.reveiller();
    else actives--;
  }

  /**
   * Prépare (hors délai du navigateur), puis exécute `travail` sur une page neuve du navigateur partagé, sous un délai
   * global (lancement + page + rendu). La place est rendue sans attendre la fermeture de la page : un navigateur
   * bloqué ne répondrait jamais. Au dépassement du délai, le processus du navigateur est tué.
   */
  async function rendre<T, A = undefined>(
    travail: (page: P, preparation: A) => Promise<T>,
    signal?: AbortSignal,
    preparer?: () => Promise<A>,
  ): Promise<T> {
    await acquerir(signal);
    const ouverte: { page: P | null } = { page: null };
    let minuteur: ReturnType<typeof setTimeout> | undefined;
    let surAnnulation: (() => void) | undefined;
    try {
      let preparation = undefined as A;
      if (preparer) {
        let minuteurPrep: ReturnType<typeof setTimeout> | undefined;
        try {
          preparation = await Promise.race([
            preparer(),
            new Promise<never>((_, rejeter) => {
              minuteurPrep = setTimeout(() => rejeter(new ErreurDelai(preparationMaxMs)), preparationMaxMs);
            }),
          ]);
        } finally {
          clearTimeout(minuteurPrep);
        }
      }
      const interruption = new Promise<never>((_, rejeter) => {
        minuteur = setTimeout(() => {
          abandonnerNavigateur(); // sans réponse : on ne le réutilise pas
          rejeter(new ErreurDelai(delaiMs));
        }, delaiMs);
        surAnnulation = () => {
          void ouverte.page?.close().catch(() => undefined);
          rejeter(new ErreurAnnulee());
        };
        signal?.addEventListener("abort", surAnnulation, { once: true });
        if (signal?.aborted) surAnnulation();
      });
      const execution = (async () => {
        const n = await obtenirNavigateur();
        const page = (ouverte.page = await n.nouvellePage());
        if (signal?.aborted) throw new ErreurAnnulee();
        return travail(page, preparation);
      })();
      execution.catch(() => undefined); // perdu face au délai : ne pas laisser d'erreur non gérée
      return await Promise.race([execution, interruption]);
    } finally {
      clearTimeout(minuteur);
      if (surAnnulation) signal?.removeEventListener("abort", surAnnulation);
      liberer(); // d'abord : rien de ce qui suit ne doit pouvoir retenir la place
      void ouverte.page?.close().catch(() => undefined); // sans attendre
    }
  }

  return { rendre, etat: () => ({ actives, enAttente: attente.length, navigateurLance: navigateur !== null }) };
}
