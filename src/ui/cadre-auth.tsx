import { LiensLegaux } from "./liens-legaux";

/** Cadre des pages de connexion : logo sur bandeau bleu nuit, carte blanche sur fond sable. */
export function CadreAuth({ titre, children }: { titre: string; children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background p-4">
      <div className="w-full max-w-sm overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="flex justify-center bg-sidebar px-6 py-5">
          {/* eslint-disable-next-line @next/next/no-img-element -- petite image statique */}
          <img src="/marque/logo-chiffredl.jpg" alt="chiffrEDL" width={220} height={66} className="h-auto w-52" />
        </div>
        <div className="space-y-4 p-6">
          <h1 className="text-xl font-semibold tracking-tight">{titre}</h1>
          {children}
        </div>
      </div>
      <div className="mt-6"><LiensLegaux /></div>
    </main>
  );
}

export const classeChamp =
  "mt-1 w-full rounded-md border border-input bg-card px-3 py-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50";
export const classeBouton =
  "w-full rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50";
export const classeLien = "block text-center text-sm text-muted-foreground hover:text-foreground hover:underline";
