import type { Metadata } from "next";
import { Bloc, PageSimple } from "@/src/ui/page-simple";

export const metadata: Metadata = { title: "Conditions générales d'utilisation" };

// Texte à fournir par l'administratrice (ou son juriste).
export default function PageCgu() {
  return (
    <PageSimple titre="Conditions générales d'utilisation">
      <Bloc titre="À venir">
        <p className="text-muted-foreground">Les conditions générales d&apos;utilisation de chiffrEDL seront publiées ici.</p>
      </Bloc>
    </PageSimple>
  );
}
