import type { Metadata } from "next";
import { CGU } from "@/src/legal/textes";
import { PageTexteLegal } from "@/src/ui/texte-legal";

export const metadata: Metadata = { title: CGU.titre };

export default function Page() {
  return <PageTexteLegal texte={CGU} />;
}
