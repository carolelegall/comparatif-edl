export type LigneCalcul = {
  quantite: number;
  prixUnitaireCentimes: number | null;
  surDevis: boolean;
  montantDevisCentimes: number | null;
  pctLocataire: number | null;
};

export type Recap = {
  depot: number;
  totalBrut: number;
  vetusteDeduite: number;
  netImputations: number;
  autresRetenues: number;
  netRetenu: number;
  totalDu: number;
  aRestituer: number;
  lignesIncompletes: number;
  /** Lignes sur devis dont le montant n'est pas encore saisi : non comptées, sans être des erreurs. */
  lignesSurDevis: number;
};

export function montantsLigne(l: LigneCalcul): { brut: number | null; net: number | null } {
  const brut = l.surDevis
    ? l.montantDevisCentimes
    : l.prixUnitaireCentimes === null
      ? null
      : Math.round(l.quantite * l.prixUnitaireCentimes);
  const net = brut === null || l.pctLocataire === null ? null : Math.round((brut * l.pctLocataire) / 100);
  return { brut, net };
}

export function calculerRecap(p: {
  lignes: LigneCalcul[];
  autresRetenuesCentimes: number[];
  depotCentimes: number | null;
}): Recap {
  let totalBrut = 0;
  let netImputations = 0;
  let lignesIncompletes = 0;
  let lignesSurDevis = 0;
  for (const ligne of p.lignes) {
    const { brut, net } = montantsLigne(ligne);
    if (ligne.surDevis && brut === null) {
      lignesSurDevis++;
      continue;
    }
    if (brut === null || net === null) {
      lignesIncompletes++;
      continue;
    }
    totalBrut += brut;
    netImputations += net;
  }
  const autresRetenues = p.autresRetenuesCentimes.reduce((a, b) => a + b, 0);
  const depot = p.depotCentimes ?? 0;
  const netRetenu = netImputations + autresRetenues;
  return {
    depot,
    totalBrut,
    vetusteDeduite: totalBrut - netImputations,
    netImputations,
    autresRetenues,
    netRetenu,
    totalDu: Math.max(0, netRetenu - depot),
    aRestituer: Math.max(0, depot - netRetenu),
    lignesIncompletes,
    lignesSurDevis,
  };
}
