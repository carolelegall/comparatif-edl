"use client";

import {
  Archive, Building2, ChevronDown, CreditCard, FileCheck2, FileText, LayoutDashboard, LifeBuoy, LogOut, Trash2, UserCog,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

type Entree = { href: string; libelle: string; icone: LucideIcon; badge?: number };

export async function seDeconnecter() {
  await fetch("/api/auth/deconnexion", { method: "POST", redirect: "manual" });
  window.location.assign("/connexion");
}

// Sur l'écran d'un dossier (tableau large), le menu se réduit aux icônes (libellés accessibles et au survol) :
// classes « group-has-[[data-pleine-largeur]]/app:… », écrites en entier pour que Tailwind les génère.

/** Logo et nom de l'application. */
export function Marque() {
  return (
    <Link href="/" className="flex items-center gap-3 rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <FileCheck2 className="size-4.5" aria-hidden />
      </span>
      <span className={`leading-tight group-has-[[data-pleine-largeur]]/app:sr-only`}>
        <span className="block text-lg font-semibold tracking-tight">chiffrEDL</span>
        <span className="block text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">Espace de travail</span>
      </span>
    </Link>
  );
}

/** Carte de l'agence (menu : Mon agence, Mon compte, Déconnexion). */
export function CarteAgence({ agenceNom }: { agenceNom: string }) {
  const initiale = agenceNom.trim().charAt(0).toUpperCase() || "A";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={`flex w-full items-center gap-3 rounded-xl border bg-card p-2.5 text-left shadow-xs outline-none transition-colors hover:border-primary/40 focus-visible:ring-[3px] focus-visible:ring-ring/40 group-has-[[data-pleine-largeur]]/app:justify-center group-has-[[data-pleine-largeur]]/app:p-1.5`}>
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent text-sm font-semibold text-accent-foreground" aria-hidden>{initiale}</span>
        <span className={`min-w-0 flex-1 group-has-[[data-pleine-largeur]]/app:sr-only`}>
          <span className="block truncate text-sm font-semibold">{agenceNom}</span>
          <span className="block text-xs text-muted-foreground">Phase de test</span>
        </span>
        <ChevronDown className={`size-4 shrink-0 text-muted-foreground group-has-[[data-pleine-largeur]]/app:hidden`} aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        <DropdownMenuItem asChild><Link href="/parametres">Mon agence</Link></DropdownMenuItem>
        <DropdownMenuItem asChild><Link href="/compte">Mon compte</Link></DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={seDeconnecter}>Déconnexion</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function MenuLateral({ agenceNom, corbeille }: { agenceNom: string; corbeille: number }) {
  const chemin = usePathname();
  const actif = (href: string) => (href === "/" ? chemin === "/" || chemin.startsWith("/dossiers") : chemin.startsWith(href));
  const groupes: { titre: string; entrees: Entree[] }[] = [
    {
      titre: "Menu principal",
      entrees: [
        { href: "/", libelle: "Tableau de bord", icone: LayoutDashboard },
        { href: "/archives", libelle: "Archives", icone: Archive },
        { href: "/corbeille", libelle: "Corbeille", icone: Trash2, badge: corbeille },
      ],
    },
    {
      titre: "Mon espace",
      entrees: [
        { href: "/parametres", libelle: "Mon agence", icone: Building2 },
        { href: "/compte", libelle: "Mon compte", icone: UserCog },
        { href: "/abonnement", libelle: "Abonnement", icone: CreditCard },
      ],
    },
    {
      titre: "Assistance",
      entrees: [
        { href: "/aide", libelle: "Centre d'aide", icone: LifeBuoy },
        { href: "/cgu", libelle: "CGU", icone: FileText },
      ],
    },
  ];
  const classe = (on: boolean) =>
    cn(
      "flex h-9 items-center gap-3 rounded-lg px-3 text-sm font-medium outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/40",
      `group-has-[[data-pleine-largeur]]/app:justify-center group-has-[[data-pleine-largeur]]/app:px-0`,
      on ? "bg-card text-foreground shadow-xs ring-1 ring-border" : "text-muted-foreground hover:bg-card/70 hover:text-foreground",
    );

  return (
    <div
      className={`sticky top-0 hidden h-screen w-64 shrink-0 flex-col gap-5 overflow-y-auto border-r bg-sidebar px-4 py-5 md:flex group-has-[[data-pleine-largeur]]/app:w-[4.5rem] group-has-[[data-pleine-largeur]]/app:px-3`}
    >
      <Marque />
      <CarteAgence agenceNom={agenceNom} />
      <nav aria-label="Menu principal" className="flex flex-1 flex-col gap-4">
        {groupes.map((g) => (
          <div key={g.titre} className="space-y-1">
            <p className={`px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground group-has-[[data-pleine-largeur]]/app:sr-only`}>{g.titre}</p>
            {g.entrees.map(({ href, libelle, icone: Icone, badge }) => (
              <Link key={href} href={href} title={libelle} aria-current={actif(href) ? "page" : undefined} className={classe(actif(href))}>
                <Icone className="size-4 shrink-0" aria-hidden />
                <span className={`flex-1 group-has-[[data-pleine-largeur]]/app:sr-only`}>{libelle}</span>
                {badge ? (
                  <span className={`rounded-full bg-accent px-1.5 text-[11px] font-semibold tabular-nums text-accent-foreground group-has-[[data-pleine-largeur]]/app:hidden`}>{badge}</span>
                ) : null}
              </Link>
            ))}
          </div>
        ))}
        <div className="mt-auto border-t pt-3">
          <button type="button" onClick={seDeconnecter} title="Déconnexion" className={cn(classe(false), "w-full")}>
            <LogOut className="size-4 shrink-0" aria-hidden />
            <span className={`group-has-[[data-pleine-largeur]]/app:sr-only`}>Déconnexion</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
