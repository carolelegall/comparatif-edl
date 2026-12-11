"use client";

import { ChevronDown, FileCheck2 } from "lucide-react";
import Link from "next/link";
import { seDeconnecter } from "./menu-lateral";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function Entete({ agenceNom }: { agenceNom: string }) {
  return (
    <header className="sticky top-0 z-20 border-b bg-card">
      <div className="flex h-16 w-full items-center justify-between px-6">
        <Link href="/" className="flex items-center gap-2.5 font-semibold tracking-tight">
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <FileCheck2 className="size-4" aria-hidden />
          </span>
          chiffrEDL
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
              <Link href="/parametres">Mon agence</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/compte">Mon compte</Link>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={seDeconnecter}>Déconnexion</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
