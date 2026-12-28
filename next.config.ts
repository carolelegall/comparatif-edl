import type { NextConfig } from "next";

/** En-têtes fixes, pour toutes les routes. La CSP, qui dépend d'un nonce par requête, est posée par middleware.ts. */
const entetesSecurite = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }, // ignoré par les navigateurs en HTTP simple
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
];

const nextConfig: NextConfig = {
  // Pilote le navigateur au moment de générer un PDF : ne doit pas être empaqueté.
  serverExternalPackages: ["playwright-core"],
  async headers() {
    return [{ source: "/:path*", headers: entetesSecurite }];
  },
};

export default nextConfig;
