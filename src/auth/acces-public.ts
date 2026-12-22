import { inscriptionOuverte } from "@/src/config/env";
import { sessionCourante } from "./session";

/** Présentation et inscription : ouvertes au public, ou prévisualisées par une administratrice connectée. */
export async function accesPublic(): Promise<boolean> {
  if (inscriptionOuverte()) return true;
  return (await sessionCourante().catch(() => null))?.administrateur === true;
}
