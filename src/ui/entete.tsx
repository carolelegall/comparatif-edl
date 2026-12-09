"use client";

import { ChevronDown, FileCheck2 } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function Entete({ agenceNom }: { agenceNom: string }) {
  async function seDeconnecter() {
    await fetch("/api/auth/deconnexion", { method: "POST", redirect: "manual" });
    window.location.assign("/connexion");
  }

  return (
    <header className="border-b bg-card">
      <div className="mx-auto flex h-16 w-full max-w-5xl items-center group-has-[[data-pleine-largeur]]/app:max-w-[88rem] justify-between px-6">
        <Link href="/" className="flex items-center gap-2.5 font-semibold tracking-tight">
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <FileCheck2 className="size-4" aria-hidden />
          </span>
          Comparatif EDL
        </Link>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="gap-1.5 text-muted-foreground hover:text-foreground">
              <span className="font-medium text-foreground">{agenceNom}</span>
              <ChevronDown aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem asChild>
              <Link href="/parametres">Paramètres de l&apos;agence</Link>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={seDeconnecter}>Déconnexion</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
