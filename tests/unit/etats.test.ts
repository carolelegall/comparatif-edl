import { normaliserEtat } from "@/src/domain/etats";

test.each([["Très bon état","BE"],["Etat d'usage","EU"],["dégradé","ME"],["NEUF","NF"],["","NC"],["Usagé","EU"]])("%s", (l, e) => expect(normaliserEtat(l)).toBe(e));
