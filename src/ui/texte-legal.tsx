import { A_COMPLETER, type TexteLegal } from "@/src/legal/textes";

/** Mise en page d'un texte juridique ; les informations encore manquantes sont surlignées. */
export function PageTexteLegal({ texte }: { texte: TexteLegal }) {
  const rendu = (p: string) =>
    p.includes(A_COMPLETER)
      ? p.split(A_COMPLETER).flatMap((morceau, i) => (i === 0 ? [morceau] : [<mark key={i} className="rounded bg-amber-100 px-1 text-amber-900">à compléter</mark>, morceau]))
      : p;
  return (
    <article className="space-y-8">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight text-primary">{texte.titre}</h1>
        <p className="text-sm text-muted-foreground">Dernière mise à jour : {texte.maj}</p>
        {texte.intro && <p className="text-base leading-relaxed">{texte.intro}</p>}
      </header>
      {texte.sections.map((s) => (
        <section key={s.titre} className="space-y-2">
          <h2 className="text-lg font-semibold">{s.titre}</h2>
          {s.paragraphes.map((p, i) => <p key={i} className="leading-relaxed text-foreground/90">{rendu(p)}</p>)}
        </section>
      ))}
    </article>
  );
}
