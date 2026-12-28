import type { Metadata } from "next";
import { CONFIDENTIALITE } from "@/src/legal/textes";
import { PageTexteLegal } from "@/src/ui/texte-legal";

export const metadata: Metadata = { title: CONFIDENTIALITE.titre };

export default function Page() {
  return <PageTexteLegal texte={CONFIDENTIALITE} />;
}
