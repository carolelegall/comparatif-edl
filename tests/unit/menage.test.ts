import { basculerElement, calculerMenage, decouperTravaux, lireDetailMenage, type DetailMenage } from "@/src/domain/menage";

describe("détail du ménage", () => {
  it("découpe les travaux de l'IA en éléments avec leur temps", () => {
    expect(decouperTravaux("four : graisse (40 min) ; sols : non nettoyés (20 min)", 1)).toEqual([
      { texte: "four : graisse (40 min)", minutes: 40, retire: false },
      { texte: "sols : non nettoyés (20 min)", minutes: 20, retire: false },
    ]);
    // Séparateur virgule et virgule dans un élément.
    expect(decouperTravaux("vitres : traces, poussière (10 min), plinthes (10 min)", 0.33).map((e) => e.texte)).toEqual([
      "vitres : traces, poussière (10 min)", "plinthes (10 min)",
    ]);
  });

  it("sans temps lisible, la ligne entière devient un élément avec le temps de la ligne", () => {
    expect(decouperTravaux("graisses brûlées sur la plaque", 1.5)).toEqual([{ texte: "graisses brûlées sur la plaque", minutes: 90, retire: false }]);
  });

  const detail: DetailMenage = {
    pieces: [
      { piece: "Chambre", plafondMinutes: 25, elements: [
        { texte: "sols (20 min)", minutes: 20, retire: false },
        { texte: "placard (20 min)", minutes: 20, retire: false },
      ] },
      { piece: "Séjour", plafondMinutes: 35, elements: [{ texte: "fenêtre : adhésifs (15 min)", minutes: 15, retire: false }] },
    ],
  };

  it("total plafonné par pièce, puis recalculé quand un élément est retiré ou remis", () => {
    expect(calculerMenage(detail)).toEqual({
      heures: 0.6667,
      travaux: "Ménage : 40 min au total. Chambre (25 min) : nettoyage de la pièce, temps maximum de la pièce — sols (20 min) ; placard (20 min) ; Séjour (15 min) : fenêtre : adhésifs (15 min)",
    });
    const sansAdhesifs = basculerElement(detail, 1, 0, true)!;
    expect(calculerMenage(sansAdhesifs)).toEqual({
      heures: 0.4167,
      travaux: "Ménage : 25 min au total. Chambre (25 min) : nettoyage de la pièce, temps maximum de la pièce — sols (20 min) ; placard (20 min)",
    });
    const sansPlacard = basculerElement(sansAdhesifs, 0, 1, true)!;
    expect(calculerMenage(sansPlacard).travaux).toBe("Ménage : 20 min au total. Chambre (20 min) : sols (20 min)");
    expect(calculerMenage(basculerElement(sansPlacard, 1, 0, false)!).heures).toBeCloseTo(35 / 60);
    expect(detail.pieces[1].elements[0].retire).toBe(false); // le détail d'origine n'est pas modifié
  });

  it("tout retiré : zéro heure ; élément inconnu : null ; détail mal formé ignoré", () => {
    let d: DetailMenage = detail;
    d = basculerElement(d, 0, 0, true)!; d = basculerElement(d, 0, 1, true)!; d = basculerElement(d, 1, 0, true)!;
    expect(calculerMenage(d)).toEqual({ heures: 0, travaux: "Ménage : 0 min au total. Aucun élément retenu." });
    expect(basculerElement(detail, 5, 0, true)).toBeNull();
    expect(lireDetailMenage(null)).toBeNull();
    expect(lireDetailMenage({ pieces: [{ piece: "X" }] })).toBeNull();
    expect(lireDetailMenage(JSON.parse(JSON.stringify(detail)))).toEqual(detail);
  });
});
