import { creerPool, ErreurAnnulee, ErreurDelai, ErreurIndisponible, type NavigateurPool } from "@/src/export/pool-rendu";

const jamais = () => new Promise<never>(() => undefined);
type PageFausse = { close: () => Promise<void>; fermee: boolean };

/** Navigateur factice : compte les lancements et les fermetures. */
function usine() {
  const etat = { lancements: 0, fermetures: 0, pages: [] as PageFausse[], pageBloquee: false };
  const lancer = async (): Promise<NavigateurPool<PageFausse>> => {
    etat.lancements++;
    return {
      nouvellePage: async () => {
        const p: PageFausse = { fermee: false, close: () => (etat.pageBloquee ? jamais() : Promise.resolve(void (p.fermee = true))) };
        etat.pages.push(p);
        return p;
      },
      tuer: () => void etat.fermetures++,
      surDeconnexion: () => undefined,
    };
  };
  return { etat, lancer };
}
const attendre = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("pool de rendu PDF", () => {
  it("réutilise un seul navigateur et ferme la page à chaque rendu", async () => {
    const { etat, lancer } = usine();
    const pool = creerPool({ lancer });
    expect(await pool.rendre(async () => 1)).toBe(1);
    expect(await pool.rendre(async () => 2)).toBe(2);
    expect(etat.lancements).toBe(1);
    expect(etat.pages.every((p) => p.fermee)).toBe(true);
  });

  it("délai dépassé : erreur, navigateur tué, page fermée, relancé au rendu suivant", async () => {
    const { etat, lancer } = usine();
    const pool = creerPool({ lancer, delaiMs: 40 });
    await expect(pool.rendre(() => jamais())).rejects.toBeInstanceOf(ErreurDelai);
    expect(etat.fermetures).toBe(1);
    expect(etat.pages[0].fermee).toBe(true);
    expect(await pool.rendre(async () => "ok")).toBe("ok");
    expect(etat.lancements).toBe(2);
    expect(pool.etat().actives).toBe(0);
  });

  it("page.close() qui ne répond jamais : la place est rendue et le rendu suivant passe", async () => {
    const { etat, lancer } = usine();
    const pool = creerPool({ lancer, simultanees: 1 });
    etat.pageBloquee = true;
    expect(await pool.rendre(async () => "premier")).toBe("premier");
    expect(pool.etat().actives).toBe(0);
    expect(await pool.rendre(async () => "second")).toBe("second");
    // Même chose en cas d'erreur du travail.
    await expect(pool.rendre(async () => { throw new Error("boum"); })).rejects.toThrow("boum");
    expect(pool.etat().actives).toBe(0);
  });

  it("délai dépassé avec une page qui ne se ferme pas : processus tué (SIGKILL), place rendue, relance", async () => {
    const { etat, lancer } = usine();
    const pool = creerPool({ lancer, simultanees: 1, delaiMs: 40 });
    etat.pageBloquee = true;
    await expect(pool.rendre(() => jamais())).rejects.toBeInstanceOf(ErreurDelai);
    expect(etat.fermetures).toBe(1); // tuer() appelé, sans attendre de réponse du navigateur
    expect(pool.etat().actives).toBe(0);
    etat.pageBloquee = false;
    expect(await pool.rendre(async () => "ok")).toBe("ok");
    expect(etat.lancements).toBe(2);
  });

  it("la préparation (base de données) a son propre délai et ne tue pas le navigateur", async () => {
    const { etat, lancer } = usine();
    const pool = creerPool<PageFausse>({ lancer, simultanees: 1, preparationMaxMs: 30, delaiMs: 5000 });
    await expect(pool.rendre(async () => 1, undefined, () => jamais())).rejects.toBeInstanceOf(ErreurDelai);
    expect(etat.fermetures).toBe(0);
    expect(pool.etat().actives).toBe(0);
    // Le délai du navigateur ne court qu'après la préparation.
    const court = creerPool<PageFausse>({ lancer, delaiMs: 40 });
    const t = await court.rendre(async (_p, prep) => prep, undefined, async () => { await attendre(80); return "prêt"; });
    expect(t).toBe("prêt");
  });

  it("le délai couvre aussi le lancement du navigateur", async () => {
    let lancements = 0;
    const pool = creerPool<PageFausse>({ delaiMs: 40, lancer: () => { lancements++; return jamais(); } });
    await expect(pool.rendre(async () => 1)).rejects.toBeInstanceOf(ErreurDelai);
    expect(pool.etat().actives).toBe(0);
    await expect(pool.rendre(async () => 1)).rejects.toBeInstanceOf(ErreurDelai); // nouveau lancement, pas le bloqué
    expect(lancements).toBe(2);
  });

  it("file pleine : refus immédiat (indisponible) ; les places sont rendues ensuite", async () => {
    const { lancer } = usine();
    const pool = creerPool({ lancer, simultanees: 1, fileMax: 1, delaiMs: 5000 });
    let finir!: () => void;
    const bloque = pool.rendre(() => new Promise<void>((r) => (finir = r)));
    await attendre(10);
    const enAttente = pool.rendre(async () => "second");
    await expect(pool.rendre(async () => "troisieme")).rejects.toBeInstanceOf(ErreurIndisponible);
    finir();
    await bloque;
    expect(await enAttente).toBe("second");
    expect(pool.etat()).toMatchObject({ actives: 0, enAttente: 0 });
  });

  it("attente trop longue : indisponible, et la place n'est pas perdue", async () => {
    const { lancer } = usine();
    const pool = creerPool({ lancer, simultanees: 1, attenteMaxMs: 30, delaiMs: 5000 });
    let finir!: () => void;
    const bloque = pool.rendre(() => new Promise<void>((r) => (finir = r)));
    await attendre(10);
    await expect(pool.rendre(async () => 1)).rejects.toBeInstanceOf(ErreurIndisponible);
    expect(pool.etat().enAttente).toBe(0);
    finir();
    await bloque;
    expect(await pool.rendre(async () => "libre")).toBe("libre");
  });

  it("place rendue après une erreur du travail", async () => {
    const { lancer } = usine();
    const pool = creerPool({ lancer, simultanees: 1 });
    await expect(pool.rendre(async () => { throw new Error("boum"); })).rejects.toThrow("boum");
    expect(pool.etat().actives).toBe(0);
    expect(await pool.rendre(async () => "ok")).toBe("ok");
  });

  it("requête annulée pendant le rendu : page fermée, place rendue", async () => {
    const { etat, lancer } = usine();
    const pool = creerPool({ lancer, simultanees: 1, delaiMs: 5000 });
    const ctrl = new AbortController();
    const rendu = pool.rendre(() => jamais(), ctrl.signal);
    await attendre(20);
    ctrl.abort();
    await expect(rendu).rejects.toBeInstanceOf(ErreurAnnulee);
    expect(etat.pages[0].fermee).toBe(true);
    expect(pool.etat().actives).toBe(0);
  });

  it("requête annulée en attente : quitte la file sans prendre de place", async () => {
    const { lancer } = usine();
    const pool = creerPool({ lancer, simultanees: 1, delaiMs: 5000 });
    let finir!: () => void;
    const bloque = pool.rendre(() => new Promise<void>((r) => (finir = r)));
    await attendre(10);
    const ctrl = new AbortController();
    const attente = pool.rendre(async () => 1, ctrl.signal);
    ctrl.abort();
    await expect(attente).rejects.toBeInstanceOf(ErreurAnnulee);
    expect(pool.etat().enAttente).toBe(0);
    finir();
    await bloque;
    expect(pool.etat().actives).toBe(0);
  });

  it("échec du lancement : l'erreur remonte, le suivant relance", async () => {
    let n = 0;
    const base = usine();
    const pool = creerPool<PageFausse>({ lancer: () => (++n === 1 ? Promise.reject(new Error("pas de chromium")) : base.lancer()) });
    await expect(pool.rendre(async () => 1)).rejects.toThrow("pas de chromium");
    expect(await pool.rendre(async () => 2)).toBe(2);
    expect(pool.etat().actives).toBe(0);
  });
});
