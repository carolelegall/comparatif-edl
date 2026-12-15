import type { Saison } from "@/src/domain/saison";

/**
 * Petites illustrations au trait, aux couleurs du logo (or et bleu nuit), affichées en haut de l'accueil
 * selon la saison. Dessinées pour chiffrEDL (aucune image extérieure).
 */
const TITRES: Record<Saison, string> = {
  NOEL: "Joyeuses fêtes de Noël",
  NOUVEL_AN: "Bonne année",
  HIVER: "Bel hiver",
  PAQUES: "Joyeuses Pâques",
  PRINTEMPS: "Bon printemps",
  ETE: "Bel été",
  AUTOMNE: "Bel automne",
};

const OR = "stroke-or";
const BLEU = "stroke-primary";

function Dessin({ saison }: { saison: Saison }) {
  switch (saison) {
    case "NOEL":
      return (
        <>
          {/* sapin */}
          <path className={BLEU} d="M100 18 L82 42 H92 L76 62 H88 L70 82 H130 L112 62 H124 L108 42 H118 Z" />
          <path className={BLEU} d="M96 82 V90 H104 V82" />
          <path className={`${OR} fill-or`} d="M100 6 l3 7 7 .5-5.5 4.5 2 7-6.5-4-6.5 4 2-7-5.5-4.5 7-.5z" />
          {[[92, 52], [108, 56], [86, 72], [114, 74], [100, 68]].map(([x, y]) => <circle key={`${x}-${y}`} className={`${OR} fill-or`} cx={x} cy={y} r="2.5" />)}
          {/* neige */}
          {[[40, 20], [58, 50], [30, 70], [150, 24], [168, 56], [140, 76], [182, 34], [20, 40]].map(([x, y]) => <circle key={`n${x}`} className={OR} cx={x} cy={y} r="1.5" />)}
        </>
      );
    case "NOUVEL_AN":
      return (
        <>
          {[[60, 35, 18], [140, 30, 22], [100, 52, 14]].map(([cx, cy, r]) => (
            <g key={cx}>
              {Array.from({ length: 12 }, (_, i) => {
                const a = (i * Math.PI) / 6;
                return <path key={i} className={i % 2 ? BLEU : OR} d={`M${cx + Math.cos(a) * r * 0.35} ${cy + Math.sin(a) * r * 0.35} L${cx + Math.cos(a) * r} ${cy + Math.sin(a) * r}`} />;
              })}
            </g>
          ))}
          {[[30, 70], [170, 72], [85, 80], [120, 84]].map(([x, y]) => <circle key={x} className={`${OR} fill-or`} cx={x} cy={y} r="1.8" />)}
        </>
      );
    case "HIVER":
      return (
        <>
          {[[60, 45, 18], [120, 35, 24], [165, 62, 12], [30, 68, 10]].map(([cx, cy, r]) => (
            <g key={cx} className={cx === 120 ? OR : BLEU}>
              {[0, 60, 120].map((d) => <path key={d} transform={`rotate(${d} ${cx} ${cy})`} d={`M${cx} ${cy - r} V${cy + r} M${cx - r * 0.3} ${cy - r * 0.75} L${cx} ${cy - r * 0.5} L${cx + r * 0.3} ${cy - r * 0.75}`} />)}
            </g>
          ))}
        </>
      );
    case "PAQUES":
      return (
        <>
          <ellipse className={BLEU} cx="78" cy="58" rx="20" ry="27" />
          <path className={OR} d="M59 52 q9-6 19 0 t19 0 M60 66 q9 6 18 0 t18 0" />
          <ellipse className={OR} cx="122" cy="62" rx="17" ry="23" />
          <path className={BLEU} d="M106 60 l6-5 6 5 6-5 6 5 6-5" />
          {/* petite fleur */}
          {[0, 72, 144, 216, 288].map((d) => <ellipse key={d} transform={`rotate(${d} 160 30)`} className={OR} cx="160" cy="23" rx="3.5" ry="6" />)}
          <circle className={`${BLEU} fill-primary`} cx="160" cy="30" r="2.5" />
          <path className={BLEU} d="M40 86 H175" />
        </>
      );
    case "PRINTEMPS":
      return (
        <>
          {[60, 100, 140].map((x, i) => (
            <g key={x}>
              <path className={BLEU} d={`M${x} 88 V${48 + i * 4}`} />
              <path className={BLEU} d={`M${x} 72 q-12-4-14-14 q12 2 14 14`} />
              <path className={i === 1 ? BLEU : OR} d={`M${x - 10} ${40 + i * 4} q0 14 10 14 q10 0 10-14 l-5 5-5-7-5 7z`} />
            </g>
          ))}
          <path className={OR} d="M30 30 q6-6 12 0 q6-6 12 0 M150 22 q5-5 10 0 q5-5 10 0" />
        </>
      );
    case "ETE":
      return (
        <>
          <circle className={OR} cx="100" cy="38" r="16" />
          {Array.from({ length: 12 }, (_, i) => {
            const a = (i * Math.PI) / 6;
            return <path key={i} className={OR} d={`M${100 + Math.cos(a) * 22} ${38 + Math.sin(a) * 22} L${100 + Math.cos(a) * 30} ${38 + Math.sin(a) * 30}`} />;
          })}
          <path className={BLEU} d="M20 74 q15-10 30 0 t30 0 t30 0 t30 0 t30 0 t30 0 M35 86 q15-10 30 0 t30 0 t30 0 t30 0 t30 0" />
        </>
      );
    case "AUTOMNE":
      return (
        <>
          {[[50, 30, -20, OR], [100, 50, 15, BLEU], [150, 28, 35, OR], [75, 72, 60, OR], [135, 74, -40, BLEU]].map(([x, y, r, c]) => (
            <g key={`${x}`} transform={`rotate(${r} ${x} ${y})`} className={c as string}>
              <path d={`M${x} ${Number(y) - 14} q12 6 0 28 q-12-22 0-28 z M${x} ${Number(y) - 10} V${Number(y) + 18}`} />
            </g>
          ))}
        </>
      );
  }
}

export function IllustrationSaison({ saison }: { saison: Saison }) {
  return (
    <figure data-testid="illustration-saison" data-saison={saison} className="flex flex-col items-center gap-1">
      <svg viewBox="0 0 200 92" role="img" aria-label={TITRES[saison]} className="h-20 w-44 fill-none stroke-[2] [stroke-linecap:round] [stroke-linejoin:round]">
        <Dessin saison={saison} />
      </svg>
      <figcaption className="text-xs font-medium tracking-wide text-accent-foreground">{TITRES[saison]}</figcaption>
    </figure>
  );
}
