import { formaterEuros } from "@/src/domain/nombres";
import { calculerRecap, montantsLigne } from "@/src/domain/recap";
import type { EtatDossierVue } from "@/src/dossiers/vue";
import { formaterDate } from "./dates";
import { PiedIdentite, type IdentiteImpression } from "./document-imputations";
import { chaineCss, TEXTE_BAS_SECURITE } from "./pied-identite";

type Props = {
  agenceNom: string;
  logoSrc: string | null;
  identite: IdentiteImpression;
  etat: EtatDossierVue;
  editeLe: string;
};

/** Constats cochés puis celui de l'analyse, sans doublon (« Absent » coché et « absent » lu dans l'état des lieux). */
const constats = (alterations: string[], constat: string) =>
  [...alterations, ...(constat && !alterations.some((a) => a.toLowerCase() === constat.trim().toLowerCase()) ? [constat] : [])].join(", ");

const dateDe = (iso: string | null) => (iso ? new Date(`${iso}T12:00:00Z`) : null);

/**
 * Document imprimable (A4) destiné au propriétaire : les points de sécurité relevés à la sortie (repérés par l'analyse
 * ou ajoutés par l'agence), avec constats et commentaires ; ceux mis à la charge du locataire sont indiqués.
 */
export function DocumentSecurite({ agenceNom, logoSrc, identite, etat, editeLe }: Props) {
  const { dossier, securite } = etat;
  const ids = new Set(etat.lignes.map((l) => l.id));
  const sortie = dateDe(dossier.dateSortie);

  return (
    <article className="document">
      <header className="entete">
        <div className="entete-haut">
          <div className="marque">
            {logoSrc && (
              // eslint-disable-next-line @next/next/no-img-element -- logo servi par notre route signée (le navigateur d'impression n'a pas de session)
              <img src={logoSrc} alt="" className="logo" data-logo />
            )}
            <p className="agence">{agenceNom}</p>
          </div>
          <div className="titre">
            <h1>Document propriétaire</h1>
            <p>Établi le {editeLe}</p>
          </div>
        </div>
        <dl className="infos">
          <div><dt>Adresse du logement</dt><dd>{dossier.adresseLogement ?? <span className="vide">Non renseigné</span>}</dd></div>
          <div><dt>Propriétaire</dt><dd>{dossier.proprietaireNom ?? <span className="vide">Non renseigné</span>}</dd></div>
          <div><dt>État des lieux de sortie</dt><dd>{sortie ? formaterDate(sortie) : <span className="vide">Non renseigné</span>}</dd></div>
        </dl>
      </header>

      <Repartition etat={etat} />

      <h2 className="titre-section">Points de sécurité à traiter</h2>
      <p className="intro">
        {securite.length === 0
          ? "Aucun point de sécurité n'a été relevé lors de l'état des lieux de sortie."
          : `Lors de l'état des lieux de sortie${sortie ? ` du ${formaterDate(sortie)}` : ""}, les points de sécurité suivants ont été relevés. Nous vous invitons à les faire traiter avant la remise en location du logement.`}
      </p>

      {securite.length > 0 && (
        <table className="securite" aria-label="Points de sécurité">
          <colgroup>
            <col className="s-lieu" /><col className="s-element" /><col className="s-constats" /><col className="s-commentaire" /><col className="s-charge" />
          </colgroup>
          <thead>
            <tr><th scope="col">Localisation</th><th scope="col">Élément</th><th scope="col">Constat</th><th scope="col">Commentaire</th><th scope="col">Prise en charge</th></tr>
          </thead>
          <tbody>
            {securite.map((p) => (
              <tr key={p.cle} data-testid="point-imprime">
                <td className="s-lieu">{p.piece}</td>
                <td>{p.element}</td>
                <td>{constats(p.alterations, p.constat) || "—"}</td>
                <td>{p.commentaire || "—"}</td>
                <td className="s-charge">{p.ligneId && ids.has(p.ligneId) ? "Imputé au locataire" : "Propriétaire"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <p className="signature">{agenceNom}</p>
      {/* Pied de page propre à ce document (la feuille de style commune parle de montants). */}
      <style>{`@page { @bottom-left { content: ${chaineCss(TEXTE_BAS_SECURITE)}; } }`}</style>
      <PiedIdentite identite={identite} texteBas={TEXTE_BAS_SECURITE} />
    </article>
  );
}

/**
 * Répartition des travaux entre locataire et propriétaire, ligne par ligne : montant des travaux, part du locataire
 * (après vétusté), part du propriétaire (vétusté et éléments non imputables). Lignes sans montant : « sur devis » ou « à compléter ».
 */
function Repartition({ etat }: { etat: EtatDossierVue }) {
  const recap = calculerRecap({ lignes: etat.lignes, autresRetenuesCentimes: [], depotCentimes: null });
  if (etat.lignes.length === 0) return null;
  return (
    <section aria-label="Répartition des travaux">
      <h2 className="titre-section">Répartition des travaux</h2>
      <table className="securite repartition">
        <colgroup><col className="r-lieu" /><col className="r-element" /><col className="r-montant" /><col className="r-montant" /><col className="r-montant" /></colgroup>
        <thead>
          <tr><th scope="col">Pièce</th><th scope="col">Élément et travaux</th><th scope="col" className="r-droite">Travaux</th><th scope="col" className="r-droite">Locataire</th><th scope="col" className="r-droite">Propriétaire</th></tr>
        </thead>
        <tbody>
          {etat.lignes.map((l) => {
            const { brut, net } = montantsLigne(l);
            const manquant = l.surDevis ? "sur devis" : "à compléter";
            return (
              <tr key={l.id} data-testid="ligne-repartition">
                <td className="s-lieu">{l.piece}</td>
                <td><strong>{l.element}</strong><span className="r-travaux">{l.travaux}</span></td>
                <td className="r-droite">{brut === null ? manquant : formaterEuros(brut)}</td>
                <td className="r-droite">{net === null ? "—" : formaterEuros(net)}</td>
                <td className="r-droite">{brut === null || net === null ? "—" : formaterEuros(brut - net)}</td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" colSpan={2}>Total</th>
            <td className="r-droite">{formaterEuros(recap.totalBrut)}</td>
            <td className="r-droite">{formaterEuros(recap.netImputations)}</td>
            <td className="r-droite fort-proprio">{formaterEuros(recap.vetusteDeduite)}</td>
          </tr>
        </tfoot>
      </table>
      {(recap.lignesSurDevis > 0 || recap.lignesIncompletes > 0) && (
        <p className="intro">Les lignes sur devis ou à compléter ne sont pas comptées dans ces totaux.</p>
      )}
    </section>
  );
}
