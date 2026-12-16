/* eslint-disable @typescript-eslint/no-explicit-any */
import Anthropic from "@anthropic-ai/sdk";
import { readFileSync } from "node:fs";
import path from "node:path";
import { ClientClaude, FauxClientIA } from "@/src/ia/client";

const fixtureSortie = readFileSync(path.join(import.meta.dirname, "../fixtures/ia/edl-sortie.json"), "utf8");

function sse(texte: string, stopReason = "end_turn"): string {
  const ev = (type: string, data: object) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
  return [
    ev("message_start", { message: { id: "msg_1", type: "message", role: "assistant", model: "claude-opus-5-5", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } }),
    ...(texte
      ? [
          ev("content_block_start", { index: 0, content_block: { type: "text", text: "" } }),
          ev("content_block_delta", { index: 0, delta: { type: "text_delta", text: texte } }),
          ev("content_block_stop", { index: 0 }),
        ]
      : []),
    ev("message_delta", { delta: { stop_reason: stopReason, stop_sequence: null }, usage: { output_tokens: 5 } }),
    ev("message_stop", {}),
  ].join("");
}

function client(reponse: () => Response) {
  const corps: { url: string; headers: Headers; body: any }[] = [];
  const fetch = async (url: any, init: any) => {
    corps.push({ url: String(url), headers: new Headers(init.headers), body: JSON.parse(init.body) });
    return reponse();
  };
  const sdk = new Anthropic({ apiKey: "test", fetch: fetch as never, maxRetries: 0 });
  return { ia: new ClientClaude(sdk), corps };
}
const flux = (texte: string, stop?: string) => () =>
  new Response(sse(texte, stop), { status: 200, headers: { "content-type": "text/event-stream" } });

const entree = {
  pdf: Buffer.from("%PDF-1.4 fake"),
  photos: [{ ref: "S1", page: 1, jpeg: Buffer.from([0xff, 0xd8, 0xff]) }],
  role: "SORTIE" as const,
};

describe("ClientClaude", () => {
  it("envoie la requête attendue en streaming et valide la sortie", async () => {
    const { ia, corps } = client(flux(fixtureSortie));
    const r = await ia.extraireEdl(entree);
    expect(r.nouvelleAdresseLocataire).toBe("8 rue des Mimosas, 44000 Nantes");
    const { body, headers } = corps[0];
    expect(body.model).toBe("claude-opus-5-5");
    expect(body.max_tokens).toBe(64000);
    expect(body.stream).toBe(true);
    expect(body.output_config.effort).toBe("medium");
    expect(body.output_config.format.type).toBe("json_schema");
    expect(body.fallbacks).toBe("default");
    expect(headers.get("anthropic-beta")).toContain("server-side-fallback-2026-07-01");
    expect(typeof body.system).toBe("string");
    const c = body.messages[0].content;
    expect(c.map((b: any) => b.type)).toEqual(["document", "text", "image", "text"]);
    expect(c[0].source.media_type).toBe("application/pdf");
    expect(c[1].text).toBe("Photo S1 (page 1)");
    expect(c[3].text).toContain("SORTIE");
  });

  it("IA_EFFORT invalide retombe sur medium, valide est transmis", async () => {
    vi.stubEnv("IA_EFFORT", "n'importe quoi");
    let t = client(flux(fixtureSortie));
    await t.ia.extraireEdl(entree);
    expect(t.corps[0].body.output_config.effort).toBe("medium");
    vi.stubEnv("IA_EFFORT", "high");
    t = client(flux(fixtureSortie));
    await t.ia.extraireEdl(entree);
    expect(t.corps[0].body.output_config.effort).toBe("high");
    vi.unstubAllEnvs();
  });

  it("réglages propres à la lecture (IA_MODELE_LECTURE, IA_EFFORT_LECTURE), sinon réglages généraux", async () => {
    vi.stubEnv("IA_MODELE_LECTURE", "claude-sonnet-5-5");
    vi.stubEnv("IA_EFFORT_LECTURE", "low");
    vi.stubEnv("IA_EFFORT", "high");
    const t = client(flux(fixtureSortie));
    await t.ia.extraireEdl(entree);
    expect(t.corps[0].body.model).toBe("claude-sonnet-5-5");
    expect(t.corps[0].body.output_config.effort).toBe("low");
    vi.unstubAllEnvs();
    const u = client(flux(fixtureSortie));
    await u.ia.extraireEdl(entree);
    expect(u.corps[0].body.model).toBe("claude-opus-5-5");
    expect(u.corps[0].body.output_config.effort).toBe("medium");
  });

  it("une image seule est envoyée comme bloc image", async () => {
    const { ia, corps } = client(flux(fixtureSortie));
    await ia.extraireEdl({ pdf: null, image: { data: Buffer.from([1, 2]), mime: "image/png" }, photos: [], role: "ENTREE" });
    const c = corps[0].body.messages[0].content;
    expect(c.map((b: any) => b.type)).toEqual(["image", "text"]);
    expect(c[0].source.media_type).toBe("image/png");
  });

  it("le signal d'annulation interrompt l'appel au SDK (TECHNIQUE) et un délai par appel est configuré", async () => {
    const ctrl = new AbortController();
    let signalRecu: AbortSignal | null | undefined;
    const fetch = (_url: any, init: any) =>
      new Promise<Response>((_ok, ko) => {
        signalRecu = init.signal;
        init.signal?.addEventListener("abort", () => ko(new DOMException("aborted", "AbortError")));
      });
    const ia = new ClientClaude(new Anthropic({ apiKey: "test", fetch: fetch as never, maxRetries: 0 }));
    const attente = ia.extraireEdl(entree, { signal: ctrl.signal });
    setTimeout(() => ctrl.abort(), 20);
    await expect(attente).rejects.toMatchObject({ code: "TECHNIQUE" });
    expect(signalRecu?.aborted).toBe(true);
  });

  it("signal déjà annulé : le faux client refuse de démarrer", async () => {
    const ctrl = new AbortController();
    ctrl.abort();
    await expect(new FauxClientIA().extraireEdl(entree, { signal: ctrl.signal })).rejects.toBeDefined();
  });

  it("refus -> REFUS", async () => {
    const { ia } = client(flux("", "refusal"));
    await expect(ia.extraireEdl(entree)).rejects.toMatchObject({ code: "REFUS" });
  });

  it("max_tokens -> ILLISIBLE", async () => {
    const { ia } = client(flux('{"logiciel":', "max_tokens"));
    await expect(ia.extraireEdl(entree)).rejects.toMatchObject({ code: "ILLISIBLE" });
  });

  it("JSON invalide ou hors schéma -> ILLISIBLE", async () => {
    await expect(client(flux("pas du json")).ia.extraireEdl(entree)).rejects.toMatchObject({ code: "ILLISIBLE" });
    await expect(client(flux('{"pieces": 3}')).ia.extraireEdl(entree)).rejects.toMatchObject({ code: "ILLISIBLE" });
  });

  it("HTTP 500 -> TECHNIQUE avec cause", async () => {
    const { ia } = client(() => new Response(JSON.stringify({ type: "error", error: { type: "api_error", message: "boom" } }), { status: 500, headers: { "content-type": "application/json" } }));
    const err = await ia.extraireEdl(entree).catch((e) => e);
    expect(err).toMatchObject({ name: "ErreurIA", code: "TECHNIQUE" });
    expect(err.cause).toBeInstanceOf(Anthropic.APIError);
  });

  it("crédits épuisés (402 billing_error ou « credit balance is too low ») -> CREDITS, message clair", async () => {
    const reponse = (status: number, type: string, message: string) => () =>
      new Response(JSON.stringify({ type: "error", error: { type, message } }), { status, headers: { "content-type": "application/json" } });
    for (const f of [
      reponse(402, "billing_error", "Insufficient credit"),
      reponse(400, "invalid_request_error", "Your credit balance is too low to access the Anthropic API."),
    ]) {
      const err = await client(f).ia.extraireEdl(entree).catch((e) => e);
      expect(err).toMatchObject({ name: "ErreurIA", code: "CREDITS", message: "Crédits d'IA épuisés : rechargez votre compte Anthropic, puis relancez l'analyse." });
    }
  });

  it("erreur réseau -> TECHNIQUE", async () => {
    const sdk = new Anthropic({ apiKey: "t", maxRetries: 0, fetch: (async () => { throw new TypeError("fetch failed"); }) as never });
    await expect(new ClientClaude(sdk).extraireEdl(entree)).rejects.toMatchObject({ code: "TECHNIQUE" });
  });

  it("document trop volumineux -> TROP_VOLUMINEUX sans appel réseau", async () => {
    const { ia, corps } = client(flux(fixtureSortie));
    await expect(ia.extraireEdl({ ...entree, pdf: Buffer.alloc(23 * 1024 * 1024) })).rejects.toMatchObject({ code: "TROP_VOLUMINEUX" });
    expect(corps).toHaveLength(0);
  });

  it("comparer envoie du texte seul et valide le schéma Comparaison", async () => {
    const fixture = readFileSync(path.join(import.meta.dirname, "../fixtures/ia/comparaison.json"), "utf8");
    const { ia, corps } = client(flux(fixture));
    const edl = JSON.parse(fixtureSortie);
    const r = await ia.comparer({ entree: edl, sortie: edl, postes: [{ code: "TRINGLE_RIDEAU", libelle: "Tringle", unite: "u", domaine: "Équipement" }], categories: [{ code: "L10", libelle: "Équipement" }] });
    expect(r.constats.length).toBeGreaterThan(0);
    const contenu = corps[0].body.messages[0].content;
    expect(contenu.every((b: any) => b.type === "text")).toBe(true);
    expect(contenu[0].text).toContain("TRINGLE_RIDEAU");
    await expect(client(flux('{"constats": 3}')).ia.comparer({ entree: edl, sortie: edl, postes: [], categories: [] })).rejects.toMatchObject({ code: "ILLISIBLE" });
  });
});
