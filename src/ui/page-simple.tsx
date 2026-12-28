import { Clock } from "lucide-react";

/** Gabarit des pages du menu : titre, phrase d'introduction, contenu. */
export function PageSimple({ titre, intro, children }: { titre: string; intro?: string; children: React.ReactNode }) {
  return (
    <div data-fond-blanc className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{titre}</h1>
        {intro && <p className="text-sm text-muted-foreground">{intro}</p>}
      </div>
      {children}
    </div>
  );
}

export function Bloc({ titre, children }: { titre: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-xl border bg-secondary p-5">
      <h2 className="font-semibold">{titre}</h2>
      <div className="space-y-2 text-sm">{children}</div>
    </section>
  );
}

export function BientotDisponible({ texte = "Bientôt disponible" }: { texte?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-accent px-2.5 py-0.5 text-xs font-medium text-accent-foreground">
      <Clock className="size-3.5" aria-hidden /> {texte}
    </span>
  );
}
