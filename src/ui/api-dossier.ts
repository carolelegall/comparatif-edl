export class ErreurApi extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "ErreurApi";
  }
}

/** Appelle l'API ; renvoie le JSON, ou lève une ErreurApi dont le message est destiné à l'utilisateur. */
export async function appelerApi<T>(url: string, init: { method?: string; json?: unknown; formData?: FormData } = {}): Promise<T> {
  let rep: Response;
  try {
    rep = await fetch(url, {
      method: init.method ?? "GET",
      cache: "no-store",
      ...(init.json !== undefined
        ? { body: JSON.stringify(init.json), headers: { "Content-Type": "application/json" } }
        : init.formData
          ? { body: init.formData }
          : {}),
    });
  } catch {
    throw new ErreurApi("Connexion impossible. Vérifiez votre réseau.", 0);
  }
  const corps = await rep.json().catch(() => null);
  if (!rep.ok) throw new ErreurApi(corps?.erreur ?? "Une erreur est survenue.", rep.status);
  return corps as T;
}

export function envoiFichier(fichier: File): FormData {
  const fd = new FormData();
  fd.append("fichier", fichier);
  return fd;
}
