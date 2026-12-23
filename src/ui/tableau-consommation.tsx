import type { MoisConsommation } from "@/src/consommation/stats";

const fmtEur = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtMois = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
const libelleMois = (m: string) => {
  const t = fmtMois.format(new Date(`${m}-15T12:00:00Z`));
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/**
 * Consommation d'IA mois par mois : analyses, et pour les administratrices seulement, coût estimé en euros et coût
 * moyen par analyse (les clients voient leur nombre d'analyses, pas le prix de l'IA).
 */
export function TableauConsommation({ mois, taux, avecCout = false }: { mois: MoisConsommation[]; taux: number; avecCout?: boolean }) {
  if (mois.length === 0) return <p className="text-muted-foreground">Aucune analyse pour l&apos;instant.</p>;
  return (
    <div className="overflow-x-auto rounded-lg border bg-card">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
            <th scope="col" className="px-3 py-2 font-medium">Mois</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">Analyses</th>
            {avecCout && <th scope="col" className="px-3 py-2 text-right font-medium">Coût de l&apos;IA</th>}
            {avecCout && <th scope="col" className="px-3 py-2 text-right font-medium">Par analyse</th>}
          </tr>
        </thead>
        <tbody>
          {mois.map((m) => (
            <tr key={m.mois} className="border-b last:border-0" data-testid="mois-consommation">
              <td className="px-3 py-2 font-medium">{libelleMois(m.mois)}</td>
              <td className="px-3 py-2 text-right tabular-nums">{m.analyses}</td>
              {avecCout && <td className="px-3 py-2 text-right tabular-nums">{fmtEur.format(m.coutUsd * taux)}</td>}
              {avecCout && <td className="px-3 py-2 text-right tabular-nums">{m.analyses > 0 ? fmtEur.format((m.coutUsd * taux) / m.analyses) : "—"}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
