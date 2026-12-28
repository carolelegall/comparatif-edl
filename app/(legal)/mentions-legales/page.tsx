import type { Metadata } from "next";
import { MENTIONS } from "@/src/legal/textes";
import { PageTexteLegal } from "@/src/ui/texte-legal";

export const metadata: Metadata = { title: MENTIONS.titre };

export default function Page() {
  return <PageTexteLegal texte={MENTIONS} />;
}
