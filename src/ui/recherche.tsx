"use client";

import { Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";

/** Champ de recherche : met à jour `?q=` (avec délai) sans toucher au filtre de statut. */
export function Recherche() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [valeur, setValeur] = useState(params.get("q") ?? "");
  const minuteur = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(minuteur.current), []);

  function changer(v: string) {
    setValeur(v);
    clearTimeout(minuteur.current);
    minuteur.current = setTimeout(() => {
      const suivant = new URLSearchParams(window.location.search);
      if (v.trim()) suivant.set("q", v.trim());
      else suivant.delete("q");
      router.replace(suivant.size ? `${pathname}?${suivant}` : pathname);
    }, 300);
  }

  return (
    <div className="relative w-full max-w-sm">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <Input
        type="search"
        value={valeur}
        onChange={(e) => changer(e.target.value)}
        placeholder="Rechercher une adresse, un locataire, un propriétaire…"
        aria-label="Rechercher un dossier"
        className="pl-9"
      />
    </div>
  );
}
