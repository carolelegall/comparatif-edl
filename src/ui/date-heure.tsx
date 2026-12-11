"use client";

import { CalendarClock } from "lucide-react";
import { useEffect, useState } from "react";

const format = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris",
});

/** Date et heure de Paris, mises à jour chaque minute (affichées seulement côté navigateur, pour éviter un décalage). */
export function DateHeure() {
  const [maintenant, setMaintenant] = useState<Date | null>(null);
  useEffect(() => {
    setMaintenant(new Date());
    const id = setInterval(() => setMaintenant(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);
  const texte = maintenant ? format.format(maintenant).replace(" à ", " · ") : "";
  return (
    <p data-testid="date-heure" className="flex min-h-5 items-center gap-2 text-xs font-medium text-muted-foreground">
      <CalendarClock className="size-4" aria-hidden />
      <span className="first-letter:uppercase">{texte}</span>
    </p>
  );
}
