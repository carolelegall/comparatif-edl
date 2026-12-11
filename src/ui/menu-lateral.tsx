"use client";

import {
  Archive, Building2, CreditCard, FileText, LayoutDashboard, LifeBuoy, LogOut, Trash2, UserCog, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

type Entree = { href: string; libelle: string; icone: LucideIcon };

const GROUPES: Entree[][] = [
  [
    { href: "/", libelle: "Tableau de bord", icone: LayoutDashboard },
    { href: "/archives", libelle: "Archives", icone: Archive },
    { href: "/corbeille", libelle: "Corbeille", icone: Trash2 },
  ],
  [
    { href: "/parametres", libelle: "Mon agence", icone: Building2 },
    { href: "/compte", libelle: "Mon compte", icone: UserCog },
    { href: "/abonnement", libelle: "Abonnement", icone: CreditCard },
  ],
  [
    { href: "/aide", libelle: "Centre d'aide", icone: LifeBuoy },
    { href: "/cgu", libelle: "CGU", icone: FileText },
  ],
];

export async function seDeconnecter() {
  await fetch("/api/auth/deconnexion", { method: "POST", redirect: "manual" });
  window.location.assign("/connexion");
}

/**
 * Menu de gauche. Sur l'écran d'un dossier (tableau large), il se réduit aux icônes ; les libellés restent
 * accessibles (aria-label) et apparaissent au survol (title).
 */
export function MenuLateral() {
  const chemin = usePathname();
  const actif = (href: string) => (href === "/" ? chemin === "/" || chemin.startsWith("/dossiers") : chemin.startsWith(href));
  const classe = (on: boolean) =>
    cn(
      "flex h-9 items-center gap-3 rounded-lg px-3 text-sm font-medium outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/40",
      "group-has-[[data-pleine-largeur]]/app:justify-center group-has-[[data-pleine-largeur]]/app:px-0",
      on ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
    );
  const libelle = "group-has-[[data-pleine-largeur]]/app:sr-only";

  return (
    <nav
      aria-label="Menu principal"
      className="sticky top-16 hidden h-[calc(100vh-4rem)] w-60 shrink-0 flex-col gap-1 overflow-y-auto border-r bg-card px-3 py-6 md:flex group-has-[[data-pleine-largeur]]/app:w-16 group-has-[[data-pleine-largeur]]/app:px-2"
    >
      {GROUPES.map((g, i) => (
        <div key={i} className={cn("space-y-1", i > 0 && "mt-3 border-t pt-3")}>
          {g.map(({ href, libelle: texte, icone: Icone }) => (
            <Link key={href} href={href} title={texte} aria-current={actif(href) ? "page" : undefined} className={classe(actif(href))}>
              <Icone className="size-4 shrink-0" aria-hidden />
              <span className={libelle}>{texte}</span>
            </Link>
          ))}
        </div>
      ))}
      <div className="mt-auto border-t pt-3">
        <button type="button" onClick={seDeconnecter} title="Déconnexion" className={cn(classe(false), "w-full")}>
          <LogOut className="size-4 shrink-0" aria-hidden />
          <span className={libelle}>Déconnexion</span>
        </button>
      </div>
    </nav>
  );
}
