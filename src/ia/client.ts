import { env, envBool, envOuDefaut } from "@/src/config/env";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { z } from "zod";
import { Comparaison, EdlExtrait, type EntreeComparaison } from "./schemas";
import { ajusterTaille, reduirePourIA } from "./taille";
import { TIMEOUT_APPEL_IA_MS } from "@/src/taches/limites";
import { SYSTEM_COMPARAISON, SYSTEM_EXTRACTION, instructionComparaison, instructionExtraction } from "./prompts";

export type Role = "ENTREE" | "SORTIE";

export type EntreeExtraction = {
  /** Exactement un de `pdf` / `image`. */
  pdf: Buffer | null;
  image?: { data: Buffer; mime: "image/jpeg" | "image/png" } | null;
  photos: { ref: string; page: number; jpeg: Buffer }[];
  role: Role;
};

/** `signal` : annulation de l'appel (tâche expirée ou budget d'analyse épuisé). */
/** Jetons consommés par un appel réussi (pour le suivi de la dépense par agence). */
export type ConsommationAppel = {
  etape: "EXTRACTION" | "COMPARAISON";
  modele: string;
  entree: number;
  sortie: number;
  cacheLecture: number;
  cacheEcriture: number;
  dureeMs: number;
};

export type OptionsAppel = { signal?: AbortSignal; surConsommation?: (c: ConsommationAppel) => Promise<void> | void };

export interface ClientIA {
  extraireEdl(e: EntreeExtraction, options?: OptionsAppel): Promise<EdlExtrait>;
  comparer(e: EntreeComparaison, options?: OptionsAppel): Promise<Comparaison>;
  /** Refs des photos retirées (volume) lors du dernier appel à `extraireEdl`, si le client le sait. */
  refsRetireesDernierAppel?(): string[];
}

export class ErreurIA extends Error {
  constructor(
    public code: "REFUS" | "ILLISIBLE" | "TECHNIQUE" | "TROP_VOLUMINEUX" | "CREDITS",
    message: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = "ErreurIA";
  }
}

export const MESSAGE_CREDITS = "Crédits d'IA épuisés : rechargez votre compte Anthropic, puis relancez l'analyse.";

/** Solde de crédits insuffisant : erreur de facturation (402 billing_error) ou ancien message « credit balance is too low ». */
export function creditsEpuises(err: unknown): boolean {
  if (!(err instanceof Anthropic.APIError)) return false;
  return err.status === 402 || err.type === "billing_error" || /credit balance/i.test(err.message);
}

function verifierEntree(e: EntreeExtraction) {
  if ((e.pdf ? 1 : 0) + (e.image ? 1 : 0) !== 1) {
    throw new Error("extraireEdl : fournir exactement un document (pdf ou image).");
  }
}

// ---------- Faux client (tests, développement) ----------

function fixture(role: Role): EdlExtrait {
  const f = role === "SORTIE" ? "edl-sortie.json" : "edl-entree.json";
  const dossier = envOuDefaut("IA_FIXTURES_DIR", path.join(path.dirname(fileURLToPath(import.meta.url)), "../../tests/fixtures/ia"));
  return JSON.parse(readFileSync(path.join(dossier, f), "utf8"));
}

function fixtureComparaison(): Comparaison {
  const dossier = envOuDefaut("IA_FIXTURES_DIR", path.join(path.dirname(fileURLToPath(import.meta.url)), "../../tests/fixtures/ia"));
  return JSON.parse(readFileSync(path.join(dossier, "comparaison.json"), "utf8"));
}

export class FauxClientIA implements ClientIA {
  constructor(
    private options: {
      extraireEdl?: (e: EntreeExtraction, options?: OptionsAppel) => Promise<EdlExtrait>;
      comparer?: (e: EntreeComparaison, options?: OptionsAppel) => Promise<Comparaison>;
      erreur?: Error;
      refsRetirees?: string[];
    } = {},
  ) {}

  refsRetireesDernierAppel(): string[] {
    return this.options.refsRetirees ?? [];
  }

  async comparer(e: EntreeComparaison, options: OptionsAppel = {}): Promise<Comparaison> {
    options.signal?.throwIfAborted();
    if (this.options.erreur) throw this.options.erreur;
    const r = this.options.comparer ? await this.options.comparer(e, options) : fixtureComparaison();
    await options.surConsommation?.({ etape: "COMPARAISON", modele: "claude-opus-5-5", entree: 20_000, sortie: 8_000, cacheLecture: 0, cacheEcriture: 0, dureeMs: 1 });
    return r;
  }

  async extraireEdl(e: EntreeExtraction, options: OptionsAppel = {}): Promise<EdlExtrait> {
    verifierEntree(e);
    options.signal?.throwIfAborted();
    if (this.options.erreur) throw this.options.erreur;
    const r = this.options.extraireEdl ? await this.options.extraireEdl(e, options) : fixture(e.role);
    // Consommation fictive, pour vérifier le suivi de la dépense (Opus 5.5 : 0,44 $ par lecture).
    await options.surConsommation?.({ etape: "EXTRACTION", modele: "claude-opus-5-5", entree: 60_000, sortie: 10_000, cacheLecture: 0, cacheEcriture: 0, dureeMs: 1 });
    return r;
  }
}

// ---------- Client Claude ----------

const EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const;
function effort(lecture = false): (typeof EFFORTS)[number] {
  // Réglage propre à la lecture des états des lieux (IA_EFFORT_LECTURE), sinon le réglage général (IA_EFFORT).
  const v = ((lecture && env("IA_EFFORT_LECTURE")) || env("IA_EFFORT")) as (typeof EFFORTS)[number] | undefined;
  return v && EFFORTS.includes(v) ? v : "medium";
}

/** Modèle : IA_MODELE_LECTURE pour la lecture des états des lieux (si défini), sinon IA_MODELE, sinon Claude Opus 5.5. */
function modele(lecture = false): string {
  return (lecture && env("IA_MODELE_LECTURE")) || envOuDefaut("IA_MODELE", "claude-opus-5-5");
}

export class ClientClaude implements ClientIA {
  /** Refs des photos retirées lors du dernier appel (pour avertir l'utilisateur). */
  dernieresRefsRetirees: string[] = [];

  constructor(private sdk: Anthropic = new Anthropic()) {} // ANTHROPIC_API_KEY

  refsRetireesDernierAppel(): string[] {
    return this.dernieresRefsRetirees;
  }

  async extraireEdl(e: EntreeExtraction, options: OptionsAppel = {}): Promise<EdlExtrait> {
    verifierEntree(e);
    const doc = e.pdf ?? e.image!.data;
    const ajuste = await ajusterTaille(doc.length, !e.pdf, await reduirePourIA(e.photos));
    if (!ajuste) throw new ErreurIA("TROP_VOLUMINEUX", "Le document est trop volumineux pour être analysé (limite ~22 Mo).");
    this.dernieresRefsRetirees = ajuste.refsRetirees;

    const contenu: Anthropic.Beta.BetaContentBlockParam[] = [];
    if (e.pdf) {
      contenu.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: e.pdf.toString("base64") } });
    } else {
      contenu.push({ type: "image", source: { type: "base64", media_type: e.image!.mime, data: e.image!.data.toString("base64") } });
    }
    for (const p of ajuste.photos) {
      contenu.push({ type: "text", text: `Photo ${p.ref} (page ${p.page})` });
      contenu.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: p.jpeg.toString("base64") } });
    }
    contenu.push({ type: "text", text: instructionExtraction(e.role) });
    return this.appelerStructure(EdlExtrait, SYSTEM_EXTRACTION, contenu, options);
  }

  async comparer(e: EntreeComparaison, options: OptionsAppel = {}): Promise<Comparaison> {
    return this.appelerStructure(Comparaison, SYSTEM_COMPARAISON, [{ type: "text", text: instructionComparaison(e) }], options);
  }

  /** Appel en sortie structurée : requête en streaming, correspondance des erreurs, validation du schéma. */
  private async appelerStructure<S extends z.ZodType>(
    schema: S,
    system: string,
    content: Anthropic.Beta.BetaContentBlockParam[],
    { signal, surConsommation }: OptionsAppel = {},
  ): Promise<z.infer<S>> {
    let message;
    try {
      // Streaming obligatoire pour max_tokens élevé (le SDK refuse sinon la requête non diffusée).
      const flux = this.sdk.beta.messages.stream(
        {
        model: modele(schema === (EdlExtrait as unknown)),
        // La réflexion de l'IA compte dans cette limite : un gros dossier (comparaison de 60 lignes et plus) dépasse 32 000 jetons.
        max_tokens: 64000,
        system,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { format: zodOutputFormat(schema), effort: effort(schema === (EdlExtrait as unknown)) },
        messages: [{ role: "user", content }],
        },
        // Délai par appel ; `maxRetries` du SDK (2 par défaut) reste dans le budget global de l'analyse.
        { timeout: TIMEOUT_APPEL_IA_MS, signal },
      );
      const debut = Date.now();
      message = await flux.finalMessage();
      // Suivi de la consommation (durée, jetons) dans les journaux du travailleur ; aucun contenu de document.
      const u = message.usage;
      console.info(
        `[ia] ${schema === (EdlExtrait as unknown) ? "extraction" : "comparaison"} modele=${message.model} duree_ms=${Date.now() - debut} ` +
          `jetons_entree=${u.input_tokens} jetons_sortie=${u.output_tokens} cache_lecture=${u.cache_read_input_tokens ?? 0} cache_ecriture=${u.cache_creation_input_tokens ?? 0} fin=${message.stop_reason}`,
      );
      // Suivi de la dépense par agence : une erreur d'enregistrement ne fait pas échouer l'analyse.
      await Promise.resolve(
        surConsommation?.({
          etape: schema === (EdlExtrait as unknown) ? "EXTRACTION" : "COMPARAISON",
          modele: message.model,
          entree: u.input_tokens,
          sortie: u.output_tokens,
          cacheLecture: u.cache_read_input_tokens ?? 0,
          cacheEcriture: u.cache_creation_input_tokens ?? 0,
          dureeMs: Date.now() - debut,
        }),
      ).catch((e) => console.error("Consommation d'IA non enregistrée", e));
    } catch (err) {
      // Le flux interprète lui-même la sortie structurée : un JSON/schéma invalide arrive en AnthropicError simple.
      if (err instanceof Anthropic.AnthropicError && !(err instanceof Anthropic.APIError) && /structured output/i.test(err.message)) {
        throw new ErreurIA("ILLISIBLE", "La réponse de l'IA n'a pas pu être interprétée.", { cause: err });
      }
      if (creditsEpuises(err)) {
        throw new ErreurIA("CREDITS", MESSAGE_CREDITS, { cause: err });
      }
      if (err instanceof Anthropic.AnthropicError) {
        // Cause technique dans les journaux (code HTTP, type, identifiant de requête) ; aucun contenu de document.
        const e = err as Error & { status?: number; type?: string; requestID?: string | null };
        console.error(
          `[ia] echec ${err.constructor.name} statut=${e.status ?? "-"} type=${e.type ?? "-"} requete=${e.requestID ?? "-"} : ${err.message.slice(0, 300)}`,
        );
        throw new ErreurIA("TECHNIQUE", "Le service d'analyse est momentanément indisponible.", { cause: err });
      }
      throw err;
    }

    if (message.stop_reason === "refusal") throw new ErreurIA("REFUS", "L'IA a refusé de traiter ce document.");
    if (message.stop_reason === "max_tokens") throw new ErreurIA("ILLISIBLE", "La réponse de l'IA est trop longue et a été tronquée.");
    const texte = message.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    let json: unknown;
    try {
      json = JSON.parse(texte);
    } catch (cause) {
      throw new ErreurIA("ILLISIBLE", "La réponse de l'IA n'a pas pu être interprétée.", { cause });
    }
    const r = schema.safeParse(json);
    if (!r.success) throw new ErreurIA("ILLISIBLE", "La réponse de l'IA ne respecte pas le format attendu.", { cause: r.error });
    return r.data;
  }
}

export function clientIA(): ClientIA {
  return envBool("IA_FAUSSE") ? new FauxClientIA() : new ClientClaude();
}
