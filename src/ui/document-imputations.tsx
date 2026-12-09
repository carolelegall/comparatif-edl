import { dureeOccupationAnnees } from "@/src/domain/duree";
import { formaterEuros } from "@/src/domain/nombres";
import { calculerRecap, montantsLigne } from "@/src/domain/recap";
import type { EtatDossierVue, LigneVue } from "@/src/dossiers/vue";
import { formaterDate } from "./dates";
import { formaterDuree, formaterPct } from "./formats";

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

/** Sept colonnes (A4 portrait) ; photos en sous-ligne sous chaque ligne qui en a. */
const COLONNES = [
  { nom: "Élément / constat", classe: "c-element" },
  { nom: "Travaux", classe: "c-travaux" },
  { nom: "Qté", classe: "c-nombre" },
  { nom: "Unité", classe: "c-unite" },
  { nom: "PU TTC", classe: "c-montant c-pu" },
  { nom: "Part locataire", classe: "c-montant c-part" },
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
        {l.montantDevisCentimes === null ? <span className="manquant">montant manquant</span> : <span>{formaterEuros(l.montantDevisCentimes)}</span>}
        <span className="petit">Sur devis</span>
      </>
    );
  }
  return <span>{l.prixUnitaireCentimes === null ? "—" : formaterEuros(l.prixUnitaireCentimes)}</span>;
}

function CellulePart({ l }: { l: LigneVue }) {
  if (l.pctLocataire === null) return <span className="manquant">à compléter</span>;
  const abattement = Math.round((100 - l.pctLocataire) * 100) / 100;
  return (
    <>
      <span>{formaterPct(l.pctLocataire)}</span>
      <span className="petit">abattement {formaterPct(abattement)}</span>
    </>
  );
}

function CelluleTotal({ l }: { l: LigneVue }) {
  const { brut, net } = montantsLigne(l);
  if (brut === null) return <span className="manquant">{l.surDevis ? "—" : "montant manquant"}</span>;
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
        <td className="c-montant"><CellulePart l={l} /></td>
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

/** Texte de pied de page de l'impression (identique à celui de la feuille de style : le pied d'identité le reprend). */
const TEXTE_BAS_DE_PAGE = "Document établi sur la base des états des lieux fournis ; montants proposés, vérifiés et validés par l'agence.";
/** Environ 120 signes par ligne dans la boîte de marge (7,5 pt sur ~145 mm). */
const SIGNES_PAR_LIGNE = 120;
const HAUTEUR_LIGNE_MM = 3.4;

const nbLignes = (texte: string) => texte.split("\n").reduce((n, l) => n + Math.max(1, Math.ceil(l.length / SIGNES_PAR_LIGNE)), 0);
/** Chaîne CSS : guillemets, barres obliques et sauts de ligne échappés. */
const chaineCss = (t: string) => `"${t.replace(/[\\"]/g, "\\$&").replace(/\r?\n/g, "\\a ")}"`;

/**
 * Identité de l'agence en pied de chaque page. À l'impression, elle prend place dans la boîte de marge basse
 * (la seule zone répétée sur chaque page sans recouvrir le contenu) : le texte est repris dans une règle @page
 * propre au document, avec une marge basse agrandie à la mesure du texte. À l'écran, c'est un simple bloc sous le document.
 */
function PiedIdentite({ identite }: { identite: IdentiteImpression }) {
  const ligne = identite.elements.join(" · ");
  if (!ligne && !identite.mentions) return null;
  const texte = [ligne, identite.mentions].filter(Boolean).join("\n");
  const hauteur = Math.ceil((nbLignes(texte) + 1) * HAUTEUR_LIGNE_MM); // + ligne du texte de bas de page
  const css = `@page { margin-bottom: ${15 + hauteur + 2}mm; @bottom-left { content: ${chaineCss(`${texte}\n${TEXTE_BAS_DE_PAGE}`)}; white-space: pre-wrap; line-height: 1.35; } @bottom-right { padding-top: 3mm; } }`;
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
          <Info libelle="Durée d'occupation">{annees === null ? null : formaterDuree(annees)}</Info>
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
        </section>
      </div>

      <PiedIdentite identite={identite} />
    </article>
  );
}
