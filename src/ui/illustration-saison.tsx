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
  RENTREE: "Bonne rentrée",
  HALLOWEEN: "Joyeux Halloween",
  PREMIER_MAI: "Bon 1er mai",
  HUIT_MAI: "8 mai 1945 · Victoire",
  QUATORZE_JUILLET: "Bonne fête nationale",
  ONZE_NOVEMBRE: "11 novembre · Armistice",
  EPIPHANIE: "Bonne Épiphanie",
  CHANDELEUR: "Bonne Chandeleur",
  SAINT_VALENTIN: "Joyeuse Saint-Valentin",
  POISSON_AVRIL: "Poisson d'avril !",
  FETE_MUSIQUE: "Bonne fête de la musique",
  FETE_MERES: "Bonne fête à toutes les mamans",
  FETE_PERES: "Bonne fête à tous les papas",
  TREVE_FIN: "Fin de la trêve hivernale le 1er avril",
  TREVE_DEBUT: "Début de la trêve hivernale",
};

const OR = "stroke-or";
const BLEU = "stroke-primary";
const ROUGE = "stroke-[#c8102e]";

/** Citrouille (trois côtes) centrée en (x, y), à l'échelle k. */
function Citrouille({ x, y, k = 1, visage = false }: { x: number; y: number; k?: number; visage?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${k})`}>
      <ellipse className={OR} cx="-9" cy="0" rx="11" ry="14" />
      <ellipse className={OR} cx="9" cy="0" rx="11" ry="14" />
      <ellipse className={OR} cx="0" cy="0" rx="8" ry="15" />
      <path className={BLEU} d="M0 -15 q1-6 6-8" />
      {visage && (
        <>
          <path className={`${BLEU} fill-primary`} d="M-9 -4 l3-5 3 5z M3 -4 l3-5 3 5z" />
          <path className={BLEU} d="M-9 5 q9 7 18 0 l-3 2 -3-2 -3 2 -3-2 -3 2z" />
        </>
      )}
    </g>
  );
}

/** Petite maison (toit, porte, fenêtre), base au centre en (x, y). */
function Maison({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <path className={BLEU} d={`M${x - 26} ${y - 30} L${x} ${y - 54} L${x + 26} ${y - 30} M${x - 20} ${y - 35} V${y} H${x + 20} V${y - 35}`} />
      <rect className={OR} x={x - 6} y={y - 18} width="12" height="18" />
      <rect className={OR} x={x + 8} y={y - 30} width="8" height="8" />
    </g>
  );
}

/** Drapeau tricolore sur sa hampe, coin haut-gauche en (x, y). */
function Drapeau({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <path className={BLEU} d={`M${x} ${y + 64} V${y - 4}`} />
      <rect className={`${BLEU} fill-primary`} x={x} y={y} width="14" height="26" />
      <rect className={BLEU} x={x + 14} y={y} width="14" height="26" />
      <rect className={`${ROUGE} fill-[#c8102e]`} x={x + 28} y={y} width="14" height="26" />
    </g>
  );
}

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
          {/* petite poule */}
          <ellipse className={BLEU} cx="62" cy="64" rx="22" ry="16" />
          <circle className={BLEU} cx="80" cy="44" r="9" />
          <path className={`${ROUGE}`} d="M75 35 q2-5 4 0 q2-5 4 0 q2-5 4 0" />
          <path className={OR} d="M89 43 l6 2-6 2" />
          <circle className={`${BLEU} fill-primary`} cx="82" cy="42" r="1.2" />
          <path className={BLEU} d="M40 60 l-8-12 9 5-1-10 8 11" />
          <path className={OR} d="M52 62 q10 9 20 0" />
          <path className={OR} d="M56 80 v7 m-3 0 h6 M68 80 v7 m-3 0 h6" />
          {/* poussin sortant de l'œuf */}
          <circle className={OR} cx="138" cy="51" r="10" />
          <circle className={`${BLEU} fill-primary`} cx="141" cy="49" r="1.2" />
          <path className={OR} d="M147 52 l5 1-5 2" />
          <path className={BLEU} d="M129 43 l4-6 4 4 4-4 4 6" />
          <path className={BLEU} d="M120 64 l6-5 6 5 6-5 6 5 6-5 v12 q0 16-18 16 q-18 0-18-16z" />
          <path className={BLEU} d="M30 88 H175" />
        </>
      );
    case "PRINTEMPS":
      return (
        <>
          {/* branche en fleurs */}
          <path className={BLEU} d="M14 22 q55 8 100 46 M52 32 q8-10 18-12 M86 52 q4-12 14-16" />
          {[[40, 26], [70, 20], [78, 42], [100, 36], [108, 62]].map(([x, y]) => (
            <g key={`${x}-${y}`}>
              {[0, 72, 144, 216, 288].map((d) => <ellipse key={d} transform={`rotate(${d} ${x} ${y})`} className={OR} cx={x} cy={y - 5} rx="3" ry="4.5" />)}
              <circle className={`${BLEU} fill-primary`} cx={x} cy={y} r="1.5" />
            </g>
          ))}
          {/* papillon */}
          <g transform="rotate(-15 156 46)">
            <path className={BLEU} d="M156 34 V58 M156 34 l-4-6 M156 34 l4-6" />
            <path className={OR} d="M156 40 q-18-16-20 0 q2 8 20 4 z M156 40 q18-16 20 0 q-2 8-20 4 z" />
            <path className={OR} d="M156 46 q-14 2-12 12 q6 2 12-8 z M156 46 q14 2 12 12 q-6 2-12-8 z" />
          </g>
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
          <Citrouille x={84} y={70} />
          <Citrouille x={124} y={76} k={0.7} />
          {[[40, 26, -20, OR], [70, 18, 30, BLEU], [150, 24, 35, OR], [176, 50, -40, BLEU], [24, 62, 60, OR]].map(([x, y, r, c]) => (
            <g key={`${x}`} transform={`rotate(${r} ${x} ${y})`} className={c as string}>
              <path d={`M${x} ${Number(y) - 12} q10 5 0 24 q-10-19 0-24 z M${x} ${Number(y) - 8} V${Number(y) + 15}`} />
            </g>
          ))}
          <path className={BLEU} d="M50 88 H160" />
        </>
      );
    case "HALLOWEEN":
      return (
        <>
          <path className={OR} d="M44 12 a16 16 0 1 0 14 24 a12 12 0 1 1 -14 -24" />
          <Citrouille x={100} y={62} k={1.4} visage />
          <path className={`${BLEU} fill-primary`} d="M150 30 q-5-7-14-4 q4 2 4 7 q3-3 6 0 q2-4 4-4 q2 0 4 4 q3-3 6 0 q0-5 4-7 q-9-3-14 4" />
          <path className={`${BLEU} fill-primary`} d="M172 56 q-3-4-8-2 q2 1 2 4 q2-2 3 0 q1-2 3-2 q2 0 3 2 q1-2 3 0 q0-3 2-4 q-5-2-8 2" />
          <path className={BLEU} d="M60 90 H145" />
        </>
      );
    case "RENTREE":
      return (
        <>
          {/* cartable */}
          <rect className={BLEU} x="62" y="38" width="50" height="44" rx="7" />
          <path className={BLEU} d="M62 52 q25 14 50 0 M78 38 q9-12 18 0" />
          <rect className={`${OR} fill-or`} x="83" y="56" width="8" height="7" rx="1.5" />
          {/* crayon */}
          <g transform="rotate(-35 140 56)">
            <rect className={OR} x="132" y="30" width="10" height="40" />
            <path className={OR} d="M132 70 l5 10 5-10 M132 36 h10" />
          </g>
          {/* pomme */}
          <path className={OR} d="M36 60 q-12 0-12 13 q0 14 12 14 q3-2 6 0 q12 0 12-14 q0-13-12-13 q-3 2-6 0z" />
          <path className={BLEU} d="M39 60 q0-6 4-9 M40 55 q6-6 10-1 q-6 4-10 1" />
        </>
      );
    case "PREMIER_MAI":
      return (
        <>
          {/* brin de muguet */}
          <path className={BLEU} d="M100 88 q-4-34 22-62" />
          {[[106, 34], [102, 46], [100, 58], [99, 70]].map(([x, y], i) => (
            <g key={i}>
              <path className={BLEU} d={`M${x + 4} ${y - 3} q4 1 6 5`} />
              <path className={OR} d={`M${x + 6} ${y + 2} q-5 0-5 6 h10 q0-6-5-6z`} />
            </g>
          ))}
          <path className={BLEU} d="M94 88 q-26-30 2-66 q10 36-2 66 M106 88 q20-24 6-52" />
        </>
      );
    case "HUIT_MAI":
      return (
        <>
          <Drapeau x={78} y={16} />
          {/* colombe */}
          <path className={OR} d="M150 46 q-10-2-14 6 q8 2 14-2 q6 10 18 4 q-6-2-8-8 q8-6 6-14 q-8 0-12 10 q-2-6-8-6 z" />
          <path className={BLEU} d="M50 88 H150" />
        </>
      );
    case "QUATORZE_JUILLET":
      return (
        <>
          <Drapeau x={60} y={22} />
          {[[140, 30, 16, OR], [170, 54, 11, ROUGE], [128, 64, 9, BLEU]].map(([cx, cy, r, c]) => (
            <g key={`${cx}`}>
              {Array.from({ length: 12 }, (_, i) => {
                const a = (i * Math.PI) / 6;
                return <path key={i} className={c as string} d={`M${Number(cx) + Math.cos(a) * Number(r) * 0.35} ${Number(cy) + Math.sin(a) * Number(r) * 0.35} L${Number(cx) + Math.cos(a) * Number(r)} ${Number(cy) + Math.sin(a) * Number(r)}`} />;
              })}
            </g>
          ))}
        </>
      );
    case "EPIPHANIE":
      return (
        <>
          {/* couronne */}
          <path className={`${OR}`} d="M78 30 l6-16 8 10 8-14 8 14 8-10 6 16 z" />
          {[84, 100, 116].map((x) => <circle key={x} className={`${OR} fill-or`} cx={x} cy={x === 100 ? 8 : 12} r="2" />)}
          {/* galette */}
          <ellipse className={OR} cx="100" cy="66" rx="44" ry="16" />
          <path className={OR} d="M56 66 v6 q0 16 44 16 q44 0 44-16 v-6" />
          <path className={BLEU} d="M74 60 l52 12 M74 72 l52-12 M88 56 l24 20 M88 76 l24-20" />
        </>
      );
    case "CHANDELEUR":
      return (
        <>
          {[0, 1, 2, 3].map((i) => <ellipse key={i} className={i % 2 ? BLEU : OR} cx="100" cy={78 - i * 8} rx={40 - i * 2} ry="7" />)}
          <path className={OR} d="M100 40 q-4-10 4-16 q-2 8 6 10" />
          <path className={BLEU} d="M82 44 q4 10 0 16 M120 46 q-2 8 2 12" />
        </>
      );
    case "SAINT_VALENTIN":
      return (
        <>
          {/* lettre d'amour */}
          <rect className={BLEU} x="62" y="40" width="64" height="44" rx="3" />
          <path className={BLEU} d="M62 43 L94 66 L126 43 M62 84 L86 62 M126 84 L102 62" />
          <path className={`${OR} fill-or`} d="M94 72 C84 65 84 56 90 55 C93 54 94 57 94 59 C94 57 95 54 98 55 C104 56 104 65 94 72 Z" />
          {/* petits cœurs qui s'envolent */}
          {[[140, 34, 1], [156, 20, 0.8], [132, 16, 0.6]].map(([x, y, k], i) => (
            <path key={i} transform={`translate(${x} ${y}) scale(${k})`} className={i === 1 ? BLEU : OR} d="M0 10 C-10 3 -10 -6 -4 -7 C-1 -8 0 -5 0 -3 C0 -5 1 -8 4 -7 C10 -6 10 3 0 10 Z" />
          ))}
        </>
      );
    case "POISSON_AVRIL":
      return (
        <>
          <path className={OR} d="M60 50 q30-30 70 0 q-40 30-70 0 z M130 50 l22-16 v32 z" />
          <circle className={`${BLEU} fill-primary`} cx="76" cy="46" r="2.5" />
          <path className={BLEU} d="M92 38 q6 12 0 24 M104 36 q6 14 0 28 M116 40 q5 10 0 20" />
          {[[40, 30], [44, 66], [170, 26]].map(([x, y]) => <circle key={x} className={BLEU} cx={x} cy={y} r="3" />)}
        </>
      );
    case "FETE_MUSIQUE":
      return (
        <>
          {/* tambour */}
          <ellipse className={BLEU} cx="80" cy="54" rx="30" ry="9" />
          <path className={BLEU} d="M50 54 V78 q30 16 60 0 V54" />
          <path className={OR} d="M50 58 L62 84 L74 60 L86 86 L98 60 L110 82" />
          {/* baguettes */}
          <path className={OR} d="M70 48 L44 22 M92 48 L116 18" />
          <circle className={`${OR} fill-or`} cx="44" cy="22" r="3" />
          <circle className={`${OR} fill-or`} cx="116" cy="18" r="3" />
          {/* notes qui s'échappent */}
          <g className={BLEU}>
            <ellipse className="fill-primary" cx="136" cy="50" rx="5" ry="3.8" transform="rotate(-20 136 50)" />
            <path d="M140 48 V24 q8 3 11 10" />
            <ellipse className="fill-primary" cx="158" cy="40" rx="5" ry="3.8" transform="rotate(-20 158 40)" />
            <ellipse className="fill-primary" cx="178" cy="34" rx="5" ry="3.8" transform="rotate(-20 178 34)" />
            <path d="M162 38 V14 L182 10 V32 M162 19 L182 15" />
          </g>
        </>
      );
    case "FETE_MERES":
      return (
        <>
          {/* bouquet */}
          {[[84, 30], [100, 22], [116, 32], [92, 44], [110, 46]].map(([x, y], i) => (
            <g key={i}>
              {[0, 72, 144, 216, 288].map((d) => <ellipse key={d} transform={`rotate(${d} ${x} ${y})`} className={i % 2 ? BLEU : OR} cx={x} cy={y - 5} rx="3.5" ry="5" />)}
              <circle className={`${OR} fill-or`} cx={x} cy={y} r="2" />
            </g>
          ))}
          <path className={BLEU} d="M90 52 L100 86 L110 52 M100 50 V86" />
          <path className={OR} d="M92 66 q8 6 16 0 q-8 10 -8 10 q0 0 -8 -10 M100 70 l-10 10 M100 70 l10 10" />
        </>
      );
    case "FETE_PERES":
      return (
        <>
          {/* paquet cadeau */}
          <rect className={BLEU} x="74" y="44" width="52" height="42" rx="3" />
          <rect className={BLEU} x="70" y="34" width="60" height="12" rx="2" />
          <path className={OR} d="M100 34 V86 M100 34 q-18-18-22-4 q4 6 22 4 q18-18 22-4 q-4 6-22 4" />
          {/* cravate */}
          <path className={OR} d="M150 20 h12 l-3 6 6 34 -9 10 -9-10 6-34 z" />
        </>
      );
    case "TREVE_DEBUT":
      return (
        <>
          <Maison x={100} y={86} />
          <path className={OR} d="M70 56 L100 28 L130 56" />
          {[[44, 30, 10], [160, 36, 12], [150, 70, 8], [50, 66, 8]].map(([cx, cy, r]) => (
            <g key={cx} className={OR}>
              {[0, 60, 120].map((d) => <path key={d} transform={`rotate(${d} ${cx} ${cy})`} d={`M${cx} ${cy - r} V${cy + r}`} />)}
            </g>
          ))}
        </>
      );
    case "TREVE_FIN":
      return (
        <>
          <Maison x={86} y={86} />
          {/* clé */}
          <circle className={OR} cx="138" cy="44" r="9" />
          <path className={OR} d="M146 50 L172 72 M164 65 l-5 6 M170 70 l-4 5" />
          {/* petit soleil */}
          <circle className={OR} cx="40" cy="26" r="7" />
          {Array.from({ length: 8 }, (_, i) => {
            const a = (i * Math.PI) / 4;
            return <path key={i} className={OR} d={`M${40 + Math.cos(a) * 10} ${26 + Math.sin(a) * 10} L${40 + Math.cos(a) * 14} ${26 + Math.sin(a) * 14}`} />;
          })}
        </>
      );
    case "ONZE_NOVEMBRE":
      return (
        <>
          {/* bleuet */}
          <path className={BLEU} d="M100 88 V46 M100 70 q-12-2-16-12 M100 62 q12-2 14-12" />
          {Array.from({ length: 10 }, (_, i) => (
            <path key={i} transform={`rotate(${i * 36} 100 36)`} className={BLEU} d="M100 36 l-3-12 3 3 3-3z" />
          ))}
          <circle className={`${OR} fill-or`} cx="100" cy="36" r="3.5" />
          <path className={OR} d="M50 88 H150" />
        </>
      );
  }
}

export function IllustrationSaison({ saison }: { saison: Saison }) {
  return (
    <figure data-testid="illustration-saison" data-saison={saison} className="group/saison flex cursor-default flex-col items-center gap-1">
      <svg viewBox="0 0 200 92" role="img" aria-label={TITRES[saison]} className="h-20 w-44 fill-none stroke-[2] transition-transform duration-300 ease-out [stroke-linecap:round] [stroke-linejoin:round] group-hover/saison:-rotate-3 group-hover/saison:scale-110 motion-reduce:transition-none motion-reduce:group-hover/saison:transform-none">
        <Dessin saison={saison} />
      </svg>
      <figcaption className="text-xs font-medium tracking-wide text-accent-foreground">{TITRES[saison]}</figcaption>
    </figure>
  );
}
