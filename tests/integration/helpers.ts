import { randomUUID } from "node:crypto";
import { prisma } from "@/src/db";

export async function creerAgenceTest() {
  return prisma.agence.create({
    data: { nom: "Agence test", email: `${randomUUID()}@test.fr`, motDePasseHash: "hash-factice" },
  });
}

export async function categorieTest() {
  return prisma.categorieVetuste.upsert({
    where: { code: "TEST" },
    update: {},
    create: { code: "TEST", libelle: "Test", type: "LINEAIRE", dureeVieAns: 10 },
  });
}
