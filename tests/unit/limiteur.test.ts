import { beforeEach, expect, test } from "vitest";
import { limiter, MAX_CLES, nombreDeCles, reinitialiserLimiteurs } from "@/src/auth/limiteur";

beforeEach(reinitialiserLimiteurs);

test("le nombre de clés est plafonné ; la plus ancienne est évincée", () => {
  for (let i = 0; i < MAX_CLES + 50; i++) limiter(`k${i}`, 1, 60_000);
  expect(nombreDeCles()).toBe(MAX_CLES);
  // k0 a été évincée : compteur repart de zéro (autorisé alors que max=1 aurait déjà bloqué le 2e appel)
  expect(limiter("k0", 1, 60_000)).toBe(true);
  // une clé récente est conservée
  expect(limiter(`k${MAX_CLES + 49}`, 1, 60_000)).toBe(false);
});
