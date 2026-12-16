import { dureeOccupationAnnees } from "@/src/domain/duree";
import { complementPct, formaterEuros } from "@/src/domain/nombres";
import { calculerRecap, montantsLigne } from "@/src/domain/recap";
import type { EtatDossierVue, LigneVue } from "@/src/dossiers/vue";
import { formaterDate } from "./dates";
import { formaterDuree, formaterPct } from "./formats";
import { cssPiedIdentite } from "./pied-identite";

/** Photo à imprimer : `src` est l'adresse signée de la route d'image (le navigateur sans tête n'a pas de session). */
export type ImageImpression = { role: "ENTREE" | "SORTIE"; src: string };

/** Pied de page d'identité : éléments non vides (joints par « · ») puis mentions complémentaires. */
export type IdentiteImpression = { elements: string[]; mentions: string | null };

type Props = {
  /** Nom commercial (ou, à défaut, nom de l'agence). */
  agenceNom: string;
  /** Adresse signée du logo, s'il y en a un. */
  logoSrc: string | null;
  identite: IdentiteImpression;
  etat: EtatDossierVue;
  /** Photos à imprimer par ligne (2 au plus, sortie d'abord). */
  images: Record<string, ImageImpression[]>;
  /** Date d'édition, déjà formatée (jj/mm/aaaa, Paris). */
  editeLe: string;
};

/** Huit colonnes (A4 portrait) ; photos en sous-ligne sous chaque ligne qui en a. */
const COLONNES = [
  { nom: "Élément / constat", classe: "c-element" },
  { nom: "Travaux", classe: "c-travaux" },
  { nom: "Qté", classe: "c-nombre" },
  { nom: "Unité", classe: "c-unite" },
  { nom: "PU TTC", classe: "c-montant c-pu" },
  { nom: "Vétusté %", classe: "c-montant c-pct" },
  { nom: "Part locataire %", classe: "c-montant c-pct c-part" },
  { nom: "Total TTC", classe: "c-montant c-total" },
] as const;

const dateDe = (iso: string | null) => (iso ? new Date(`${iso}T12:00:00Z`) : null);
const LIBELLE_ROLE = { ENTREE: "Entrée", SORTIE: "Sortie" } as const;

function Constat({ role, code, obs }: { role: "Entrée" | "Sortie"; code: string; obs: string | null }) {
  return (
    <div className="constat">
      <span className="constat-ligne">{role} : <span className="etat">{code}</span></span>
      {obs && <span className="obs">{obs}</span>}
    </div>
  );
}

function CelluleUnitaire({ l }: { l: LigneVue }) {
  if (l.surDevis) {
    return (
      <>
        {l.montantDevisCentimes !== null && <span>{formaterEuros(l.montantDevisCentimes)}</span>}
        <span className="petit">Sur devis</span>
      </>
    );
  }
  return <span>{l.prixUnitaireCentimes === null ? "—" : formaterEuros(l.prixUnitaireCentimes)}</span>;
}

function CellulePct({ pct }: { pct: number | null }) {
  return pct === null ? <span className="manquant">à compléter</span> : <span>{formaterPct(pct)}</span>;
}

function CelluleTotal({ l }: { l: LigneVue }) {
  const { brut, net } = montantsLigne(l);
  if (brut === null) return l.surDevis ? <span>sur devis</span> : <span className="manquant">montant manquant</span>;
  return (
    <>
      <span className="fort">{net === null ? "—" : formaterEuros(net)}</span>
      {(net === null || net !== brut) && <span className="petit">{formaterEuros(brut)} brut</span>}
    </>
  );
}

function LigneImpression({ l, images }: { l: LigneVue; images: ImageImpression[] }) {
  return (
    <tbody className="ligne">
      <tr>
        <td className="c-element">
          <strong className="element">{l.element}</strong>
          <Constat role="Entrée" code={l.etatEntree} obs={l.obsEntree} />
          <Constat role="Sortie" code={l.etatSortie} obs={l.obsSortie} />
        </td>
        <td className="c-travaux">
          {l.travaux}
          <span className="domaine">{l.domaine}</span>
        </td>
        <td className="c-nombre">{l.quantite.toLocaleString("fr-FR")}</td>
        <td className="c-unite">{l.unite}</td>
        <td className="c-montant"><CelluleUnitaire l={l} /></td>
        <td className="c-montant"><CellulePct pct={l.pctLocataire === null ? null : complementPct(l.pctLocataire)} /></td>
        <td className="c-montant c-part"><CellulePct pct={l.pctLocataire} /></td>
        <td className="c-montant"><CelluleTotal l={l} /></td>
      </tr>
      {images.length > 0 && (
        <tr className="photos-ligne">
          <td colSpan={COLONNES.length}>
            <div className="photos">
              {images.map((im, i) => (
                <figure key={i}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- image d'impression servie par notre route signée */}
                  <img src={im.src} alt={`Photo ${LIBELLE_ROLE[im.role].toLowerCase()}`} />
                  <figcaption>{LIBELLE_ROLE[im.role]}</figcaption>
                </figure>
              ))}
            </div>
          </td>
        </tr>
      )}
    </tbody>
  );
}

function Info({ libelle, children }: { libelle: string; children: React.ReactNode }) {
  return (
    <div>
      <dt>{libelle}</dt>
      <dd>{children ?? <span className="vide">Non renseigné</span>}</dd>
    </div>
  );
}

/**
 * Identité de l'agence en pied de chaque page. À l'impression, elle prend place dans la boîte de marge basse
 * (la seule zone répétée sur chaque page sans recouvrir le contenu) : le texte est repris dans une règle @page
 * propre au document, avec une marge basse agrandie à la mesure du texte. À l'écran, c'est un simple bloc sous le document.
 */
export function PiedIdentite({ identite, texteBas }: { identite: IdentiteImpression; texteBas?: string }) {
  const ligne = identite.elements.join(" · ");
  if (!ligne && !identite.mentions) return null;
  const css = cssPiedIdentite(ligne, identite.mentions, texteBas);
  if (!css) return null;
  return (
    <>
      <style>{css}</style>
      <footer className="pied-identite" aria-label="Identité de l'agence">
        {ligne && <p>{ligne}</p>}
        {identite.mentions && <p className="mentions">{identite.mentions}</p>}
      </footer>
    </>
  );
}

/** Document imprimable (A4) d'un dossier : en-tête, imputations par pièce, autres retenues, récapitulatif. */
export function DocumentImputations({ agenceNom, logoSrc, identite, etat, images, editeLe }: Props) {
  const { dossier, lignes, retenues } = etat;
  const recap = calculerRecap({ lignes, autresRetenuesCentimes: retenues.map((r) => r.montantCentimes), depotCentimes: dossier.depotCentimes });
  const entree = dateDe(dossier.dateEntree);
  const sortie = dateDe(dossier.dateSortie);
  const { annees } = dureeOccupationAnnees(entree, sortie);
  const pieces = new Map<string, LigneVue[]>();
  for (const l of lignes) pieces.set(l.piece, [...(pieces.get(l.piece) ?? []), l]);
  const restitution = recap.aRestituer > 0;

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
            <h1>Imputations locatives</h1>
            <p>Établi le {editeLe}</p>
          </div>
        </div>
        <dl className="infos">
          <Info libelle="Adresse du logement">{dossier.adresseLogement}</Info>
          <Info libelle="Locataire">{dossier.locataireNom}</Info>
          <Info libelle="Nouvelle adresse du locataire">{dossier.nouvelleAdresse}</Info>
          <Info libelle="Date d'entrée">{entree && formaterDate(entree)}</Info>
          <Info libelle="Date de sortie">{sortie && formaterDate(sortie)}</Info>
          <Info libelle="Durée d'occupation">{annees === null ? null : formaterDuree(entree, sortie)}</Info>
          <Info libelle="Dépôt de garantie">{dossier.depotCentimes === null ? null : formaterEuros(dossier.depotCentimes)}</Info>
        </dl>
      </header>

      <section aria-label="Imputations locatives">
        {pieces.size === 0 && <p className="vide">Aucune imputation.</p>}
        {[...pieces.entries()].map(([piece, items]) => {
          const sousTotal = items.reduce((t, l) => t + (montantsLigne(l).net ?? 0), 0);
          return (
            <table key={piece} className="imputations" data-piece={piece}>
              <colgroup>{COLONNES.map((c, i) => <col key={i} className={c.classe} />)}</colgroup>
              <thead>
                <tr className="piece">
                  <th colSpan={COLONNES.length} scope="colgroup">
                    <span className="piece-nom">{piece}</span>
                    <span className="piece-total">Sous-total net <strong>{formaterEuros(sousTotal)}</strong></span>
                  </th>
                </tr>
                <tr className="colonnes">
                  {COLONNES.map((c, i) => <th key={i} scope="col" className={c.classe}>{c.nom}</th>)}
                </tr>
              </thead>
              {items.map((l) => <LigneImpression key={l.id} l={l} images={images[l.id] ?? []} />)}
            </table>
          );
        })}
      </section>

      <div className="bas">
        {retenues.length > 0 && (
          <section className="retenues" aria-label="Autres retenues">
            <h2>Autres retenues</h2>
            <ul>
              {retenues.map((r) => (
                <li key={r.id}><span>{r.libelle}</span><span>{formaterEuros(r.montantCentimes)}</span></li>
              ))}
            </ul>
          </section>
        )}
        <section className="recap" aria-label="Récapitulatif">
          <h2>Récapitulatif</h2>
          <dl>
            <div><dt>Dépôt de garantie</dt><dd>{formaterEuros(recap.depot)}</dd></div>
            <div><dt>Total des imputations (brut)</dt><dd>{formaterEuros(recap.totalBrut)}</dd></div>
            <div><dt>Vétusté déduite</dt><dd>{recap.vetusteDeduite > 0 ? "− " : ""}{formaterEuros(recap.vetusteDeduite)}</dd></div>
            <div><dt>Imputations après vétusté</dt><dd>{formaterEuros(recap.netImputations)}</dd></div>
            <div><dt>Autres retenues</dt><dd>{formaterEuros(recap.autresRetenues)}</dd></div>
            <div className="sous-total"><dt>Net retenu</dt><dd>{formaterEuros(recap.netRetenu)}</dd></div>
            <div className="resultat">
              <dt>{restitution ? "Somme à restituer" : "Total dû par le locataire"}</dt>
              <dd>{formaterEuros(restitution ? recap.aRestituer : recap.totalDu)}</dd>
            </div>
          </dl>
          {recap.lignesIncompletes > 0 && (
            <p className="incompletes">
              {recap.lignesIncompletes} ligne{recap.lignesIncompletes > 1 ? "s" : ""} incomplète{recap.lignesIncompletes > 1 ? "s" : ""} (montant manquant ou vétusté à compléter) :{" "}
              {recap.lignesIncompletes > 1 ? "non comptées" : "non comptée"} dans ce total.
            </p>
          )}
          {recap.lignesSurDevis > 0 && (
            <p className="sur-devis">
              {recap.lignesSurDevis} ligne{recap.lignesSurDevis > 1 ? "s" : ""} sur devis : montant{recap.lignesSurDevis > 1 ? "s" : ""} à venir, non compté{recap.lignesSurDevis > 1 ? "s" : ""} dans ce total.
            </p>
          )}
        </section>
      </div>

      <PiedIdentite identite={identite} />
    </article>
  );
}
