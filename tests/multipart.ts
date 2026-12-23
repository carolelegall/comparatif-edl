export type PartieFichier = { champ: string; nom: string; octets: number; entete?: string };
export type PartieChamp = { champ: string; valeur: string };

/**
 * Corps multipart généré à la demande (jamais entièrement en mémoire). `lu()` donne le nombre d'octets
 * effectivement produits, pour vérifier que le récepteur n'a pas lu au-delà d'un refus.
 */
export function corpsMultipart(parties: (PartieFichier | PartieChamp)[], taillePas = 64 * 1024) {
  const B = "----frontiere-test";
  let produit = 0;
  const bloc = Buffer.alloc(taillePas, 0x41);
  async function* generer() {
    for (const p of parties) {
      if ("valeur" in p) {
        yield Buffer.from(`--${B}\r\nContent-Disposition: form-data; name="${p.champ}"\r\n\r\n${p.valeur}\r\n`);
        continue;
      }
      yield Buffer.from(`--${B}\r\nContent-Disposition: form-data; name="${p.champ}"; filename="${p.nom}"\r\nContent-Type: application/octet-stream\r\n\r\n`);
      const tete = Buffer.from(p.entete ?? "%PDF-1.4\n", "latin1");
      yield tete;
      let reste = p.octets - tete.length;
      while (reste > 0) {
        const n = Math.min(reste, bloc.length);
        produit += n;
        reste -= n;
        yield n === bloc.length ? bloc : bloc.subarray(0, n);
      }
      yield Buffer.from("\r\n");
    }
    yield Buffer.from(`--${B}--\r\n`);
  }
  const it = generer();
  // Flux web tiré à la demande (un morceau par lecture) ; l'annulation arrête la production.
  const web = new ReadableStream<Uint8Array>(
    {
      async pull(ctrl) {
        const { done, value } = await it.next();
        if (done) ctrl.close();
        else ctrl.enqueue(value);
      },
      async cancel() {
        await it.return(undefined);
      },
    },
    { highWaterMark: 0 },
  );
  return {
    contentType: `multipart/form-data; boundary=${B}`,
    web,
    lu: () => produit,
  };
}

export const MO = 1024 * 1024;
