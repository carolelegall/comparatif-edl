"use client";

import {
  Archive, BookOpen, Building2, ChevronDown, CreditCard, FileText, LayoutDashboard, Library, LifeBuoy, LogOut, Percent, Trash2, UserCog,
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

/** Logo de l'application (provisoire : public/marque/), sur le fond bleu nuit du menu ; icône seule quand le menu est réduit. */
export function Marque() {
  return (
    <Link href="/" aria-label="chiffrEDL, tableau de bord" className="block rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-or/60">
      {/* eslint-disable-next-line @next/next/no-img-element -- petite image statique */}
      <img src="/marque/logo-chiffredl.jpg" alt="" width={240} height={72} className="group-has-[[data-pleine-largeur]]/app:hidden h-auto w-full max-w-60" />
      {/* eslint-disable-next-line @next/next/no-img-element -- petite image statique */}
      <img src="/marque/icone-chiffredl.jpg" alt="" width={48} height={38} className="hidden group-has-[[data-pleine-largeur]]/app:block mx-auto h-auto w-12" />
    </Link>
  );
}

/** Carte de l'agence (menu : Mon agence, Mon compte, Déconnexion). */
export function CarteAgence({ agenceNom }: { agenceNom: string }) {
  const initiale = agenceNom.trim().charAt(0).toUpperCase() || "A";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={`flex w-full items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-2.5 text-left text-sidebar-foreground outline-none transition-colors hover:border-or/50 focus-visible:ring-[3px] focus-visible:ring-or/60 group-has-[[data-pleine-largeur]]/app:justify-center group-has-[[data-pleine-largeur]]/app:p-1.5`}>
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-or text-sm font-semibold text-[#02142f]" aria-hidden>{initiale}</span>
        <span className={`min-w-0 flex-1 group-has-[[data-pleine-largeur]]/app:sr-only`}>
          <span className="block truncate text-sm font-semibold">{agenceNom}</span>
          <span className="block text-xs text-sidebar-muted">Phase de test</span>
        </span>
        <ChevronDown className={`size-4 shrink-0 text-sidebar-muted group-has-[[data-pleine-largeur]]/app:hidden`} aria-hidden />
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

export function MenuLateral({
  agenceNom, corbeille, propositions = 0, propositionsVetuste = 0, administrateur = false,
}: { agenceNom: string; corbeille: number; propositions?: number; propositionsVetuste?: number; administrateur?: boolean }) {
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
        // Pastille : nouveaux prix communs proposés, à accepter ou non par l'agence.
        { href: "/bibliotheque", libelle: "Bibliothèque de prix", icone: BookOpen, badge: propositions },
        { href: "/vetuste", libelle: "Grille de vétusté", icone: Percent, badge: propositionsVetuste },
        { href: "/abonnement", libelle: "Abonnement", icone: CreditCard },
      ],
    },
    ...(administrateur
      ? [{
          titre: "Administration",
          entrees: [
            { href: "/administration/bibliotheque", libelle: "Bibliothèque commune", icone: Library },
            { href: "/administration/vetuste", libelle: "Grille de vétusté commune", icone: Percent },
          ],
        }]
      : []),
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
      "focus-visible:ring-or/60",
      on ? "bg-sidebar-active text-white shadow-[inset_3px_0_0_var(--or)]" : "text-sidebar-muted hover:bg-white/5 hover:text-sidebar-foreground",
    );

  return (
    <div
      className={`sticky top-0 hidden h-screen w-64 shrink-0 flex-col gap-5 overflow-y-auto bg-sidebar px-4 py-5 text-sidebar-foreground md:flex group-has-[[data-pleine-largeur]]/app:w-[4.5rem] group-has-[[data-pleine-largeur]]/app:px-3`}
    >
      <Marque />
      <CarteAgence agenceNom={agenceNom} />
      <nav aria-label="Menu principal" className="flex flex-1 flex-col gap-4">
        {groupes.map((g) => (
          <div key={g.titre} className="space-y-1">
            <p className={`px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-or/80 group-has-[[data-pleine-largeur]]/app:sr-only`}>{g.titre}</p>
            {g.entrees.map(({ href, libelle, icone: Icone, badge }) => (
              <Link key={href} href={href} title={libelle} aria-current={actif(href) ? "page" : undefined} className={classe(actif(href))}>
                <Icone className="size-4 shrink-0" aria-hidden />
                <span className={`flex-1 group-has-[[data-pleine-largeur]]/app:sr-only`}>{libelle}</span>
                {badge ? (
                  <span className={`rounded-full bg-or px-1.5 text-[11px] font-semibold tabular-nums text-[#02142f] group-has-[[data-pleine-largeur]]/app:hidden`}>{badge}</span>
                ) : null}
              </Link>
            ))}
          </div>
        ))}
        <div className="mt-auto border-t border-white/10 pt-3">
          <button type="button" onClick={seDeconnecter} title="Déconnexion" className={cn(classe(false), "w-full")}>
            <LogOut className="size-4 shrink-0" aria-hidden />
            <span className={`group-has-[[data-pleine-largeur]]/app:sr-only`}>Déconnexion</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
