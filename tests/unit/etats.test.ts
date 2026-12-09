import { normaliserEtat } from "@/src/domain/etats";

test.each([["Très bon état","BE"],["Etat d'usage","EU"],["dégradé","ME"],["NEUF","NF"],["","NC"],["Usagé","EU"],["Bon","BE"],["Mauvais","ME"],["D'usage","EU"],["D’usage","EU"],["État neuf","NF"]])("%s", (l, e) => expect(normaliserEtat(l)).toBe(e));
