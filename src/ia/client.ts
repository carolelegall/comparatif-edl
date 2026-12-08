import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { readFileSync } from "node:fs";
import path from "node:path";
import { EdlExtrait } from "./schemas";
import { SYSTEM_EXTRACTION, instructionExtraction } from "./prompts";

export type Role = "ENTREE" | "SORTIE";

export type EntreeExtraction = {
  /** Exactement un de `pdf` / `image`. */
  pdf: Buffer | null;
  image?: { data: Buffer; mime: "image/jpeg" | "image/png" } | null;
  photos: { ref: string; page: number; jpeg: Buffer }[];
  role: Role;
};

export interface ClientIA {
  extraireEdl(e: EntreeExtraction): Promise<EdlExtrait>;
}

export class ErreurIA extends Error {
  constructor(
    public code: "REFUS" | "ILLISIBLE" | "TECHNIQUE",
    message: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = "ErreurIA";
  }
}

function verifierEntree(e: EntreeExtraction) {
  if ((e.pdf ? 1 : 0) + (e.image ? 1 : 0) !== 1) {
    throw new Error("extraireEdl : fournir exactement un document (pdf ou image).");
  }
}

// ---------- Faux client (tests, développement) ----------

function fixture(role: Role): EdlExtrait {
  const f = role === "SORTIE" ? "edl-sortie.json" : "edl-entree.json";
  return JSON.parse(readFileSync(path.join(process.cwd(), "tests/fixtures/ia", f), "utf8"));
}

export class FauxClientIA implements ClientIA {
  constructor(private options: { extraireEdl?: (e: EntreeExtraction) => Promise<EdlExtrait>; erreur?: Error } = {}) {}

  async extraireEdl(e: EntreeExtraction): Promise<EdlExtrait> {
    verifierEntree(e);
    if (this.options.erreur) throw this.options.erreur;
    if (this.options.extraireEdl) return this.options.extraireEdl(e);
    return fixture(e.role);
  }
}

// ---------- Client Claude ----------

export class ClientClaude implements ClientIA {
  private sdk = new Anthropic(); // ANTHROPIC_API_KEY

  async extraireEdl(e: EntreeExtraction): Promise<EdlExtrait> {
    verifierEntree(e);
    const contenu: Anthropic.Beta.BetaContentBlockParam[] = [];
    if (e.pdf) {
      contenu.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: e.pdf.toString("base64") } });
    } else if (e.image) {
      contenu.push({ type: "image", source: { type: "base64", media_type: e.image.mime, data: e.image.data.toString("base64") } });
    }
    for (const p of e.photos) {
      contenu.push({ type: "text", text: `Photo ${p.ref} (page ${p.page})` });
      contenu.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: p.jpeg.toString("base64") } });
    }
    contenu.push({ type: "text", text: instructionExtraction(e.role) });

    try {
      const r = await this.sdk.beta.messages.parse({
        model: process.env.IA_MODELE ?? "claude-opus-5-5",
        max_tokens: 32000,
        system: SYSTEM_EXTRACTION,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { format: zodOutputFormat(EdlExtrait), effort: (process.env.IA_EFFORT ?? "medium") as "low" | "medium" | "high" },
        messages: [{ role: "user", content: contenu }],
      });
      if (r.stop_reason === "refusal") throw new ErreurIA("REFUS", "L'IA a refusé de traiter ce document.");
      if (r.stop_reason === "max_tokens") throw new ErreurIA("ILLISIBLE", "La réponse de l'IA est trop longue et a été tronquée.");
      if (!r.parsed_output) throw new ErreurIA("ILLISIBLE", "La réponse de l'IA n'a pas pu être interprétée.");
      return r.parsed_output;
    } catch (err) {
      if (err instanceof ErreurIA) throw err;
      if (err instanceof Anthropic.APIError || err instanceof Anthropic.APIConnectionError) {
        throw new ErreurIA("TECHNIQUE", "Le service d'analyse est momentanément indisponible.", { cause: err });
      }
      throw err;
    }
  }
}

export function clientIA(): ClientIA {
  return process.env.IA_FAUSSE ? new FauxClientIA() : new ClientClaude();
}
