import { NextResponse, type NextRequest } from "next/server";

/**
 * Politique de sécurité du contenu (CSP) avec un nonce par requête.
 * Next.js lit le nonce dans l'en-tête de requête `Content-Security-Policy` et le pose sur ses propres <script> ;
 * `'strict-dynamic'` autorise ensuite les scripts qu'ils chargent. Aucun script en ligne sans nonce, aucun eval.
 *
 * `style-src 'unsafe-inline'` est volontaire : Next/Tailwind/Radix posent des attributs `style` et la page
 * d'impression embarque un <style> pour `@page`. Un style en ligne ne permet pas d'exécuter de code ; le risque
 * résiduel (exfiltration par CSS) est borné par `default-src`, `img-src` et `connect-src` à l'origine seule.
 *
 * Cette politique couvre aussi la page d'impression : le Chromium de génération du PDF ne peut donc charger
 * aucune ressource extérieure, y compris via une redirection (que le filtre de requêtes de `genererPdf` ne voit pas).
 */
export function politiqueCsp(nonce: string, production: boolean): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${production ? "" : " 'unsafe-eval'"}`, // eval : rechargement à chaud en développement seulement
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self'${production ? "" : " ws:"}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

export function middleware(req: NextRequest) {
  // Visiteur sans session qui arrive sur le site : la page de présentation plutôt que la connexion.
  if (req.nextUrl.pathname === "/" && !req.cookies.has("session")) return NextResponse.redirect(new URL("/presentation", req.url));
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = politiqueCsp(nonce, process.env.NODE_ENV === "production");
  const entetes = new Headers(req.headers);
  entetes.set("x-nonce", nonce);
  entetes.set("Content-Security-Policy", csp);
  const rep = NextResponse.next({ request: { headers: entetes } });
  rep.headers.set("Content-Security-Policy", csp);
  return rep;
}

export const config = {
  // Pages seulement. Sont exclus : les ressources statiques et les routes /api (réponses JSON/fichiers : pas de nonce
  // à porter, et Next.js tamponne puis tronque à 10 Mo les corps de requête qui traversent un middleware, ce qui
  // casserait le dépôt de fichiers jusqu'à 50 Mo). Ces routes gardent les en-têtes fixes de next.config.ts.
  matcher: [{ source: "/((?!api/|_next/static|_next/image|favicon.ico).*)" }],
};
