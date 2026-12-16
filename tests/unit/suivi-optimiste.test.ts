import { afficher, creerSuivi, demarrer, echouer, imposer, reussir } from "@/src/ui/suivi-optimiste";

type L = { prix: number; qte: number };
const depart: L = { prix: 10, qte: 2 };

describe("suivi optimiste", () => {
  it("applique les modifications en cours sur la version confirmée", () => {
    let s = creerSuivi(depart);
    s = demarrer(s, 1, { prix: 20 });
    s = demarrer(s, 2, { qte: 3 });
    expect(afficher(s)).toEqual({ prix: 20, qte: 3 });
  });

  it("deux modifications en vol qui échouent toutes les deux : retour à la version du serveur", () => {
    let s = creerSuivi(depart);
    s = demarrer(s, 1, { prix: 20 });
    s = demarrer(s, 2, { qte: 3 });
    s = echouer(s, 2); // la plus récente échoue d'abord
    expect(afficher(s)).toEqual({ prix: 20, qte: 2 });
    s = echouer(s, 1);
    expect(afficher(s)).toEqual(depart);
    // et dans l'autre ordre
    let t = creerSuivi(depart);
    t = demarrer(t, 1, { prix: 20 });
    t = demarrer(t, 2, { qte: 3 });
    t = echouer(echouer(t, 1), 2);
    expect(afficher(t)).toEqual(depart);
  });

  it("la première échoue, la seconde réussit : seule la valeur enregistrée reste", () => {
    let s = creerSuivi(depart);
    s = demarrer(s, 1, { prix: 20 });
    s = demarrer(s, 2, { qte: 3 });
    s = echouer(s, 1);
    expect(afficher(s)).toEqual({ prix: 10, qte: 3 });
    s = reussir(s, 2, { prix: 10, qte: 3 });
    expect(afficher(s)).toEqual({ prix: 10, qte: 3 });
    expect(s.attente).toEqual([]);
  });

  it("la première réussit, la seconde échoue : on garde la valeur confirmée de la première", () => {
    let s = creerSuivi(depart);
    s = demarrer(s, 1, { prix: 20 });
    s = demarrer(s, 2, { qte: 3 });
    s = reussir(s, 1, { prix: 20, qte: 2 });
    expect(afficher(s)).toEqual({ prix: 20, qte: 3 }); // la seconde est encore en vol
    s = echouer(s, 2);
    expect(afficher(s)).toEqual({ prix: 20, qte: 2 });
  });

  it("réponses dans le désordre : une réponse ancienne n'écrase pas une version plus récente", () => {
    let s = creerSuivi(depart);
    s = demarrer(s, 1, { prix: 20 });
    s = demarrer(s, 2, { prix: 30 });
    s = reussir(s, 2, { prix: 30, qte: 2 });
    s = reussir(s, 1, { prix: 20, qte: 2 }); // arrive après
    expect(s.confirme).toEqual({ prix: 30, qte: 2 });
    expect(afficher(s)).toEqual({ prix: 30, qte: 2 });
    expect(s.attente).toEqual([]);
  });

  it("une modification plus ancienne encore en vol ne masque pas la version confirmée plus récente", () => {
    let s = creerSuivi(depart);
    s = demarrer(s, 1, { prix: 20 });
    s = demarrer(s, 2, { prix: 30 });
    s = reussir(s, 2, { prix: 30, qte: 2 });
    expect(afficher(s)).toEqual({ prix: 30, qte: 2 });
  });

  it("imposer remplace la référence (photos, devis, recalcul)", () => {
    let s = creerSuivi(depart);
    s = demarrer(s, 1, { qte: 5 });
    s = imposer(s, 2, { prix: 99, qte: 2 });
    expect(afficher(s)).toEqual({ prix: 99, qte: 2 });
  });
});
