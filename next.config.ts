import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pilote le navigateur au moment de générer un PDF : ne doit pas être empaqueté.
  serverExternalPackages: ["playwright-core"],
};

export default nextConfig;
