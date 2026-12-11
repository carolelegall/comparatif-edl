import { env, envOuDefaut } from "@/src/config/env";
import { createWriteStream } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import type { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import path from "node:path";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

/** L'objet demandé n'existe pas dans le stockage. */
export class FichierIntrouvable extends Error {
  constructor(message = "Fichier introuvable") {
    super(message);
    this.name = "FichierIntrouvable";
  }
}

export interface Stockage {
  ecrire(cle: string, data: Buffer, mime: string): Promise<void>;
  /** Écrit un flux ; la taille du flux doit être bornée par l'appelant (50 Mo) : S3 le met en mémoire. */
  ecrireFlux(cle: string, flux: Readable, mime: string): Promise<void>;
  lire(cle: string): Promise<Buffer>;
  supprimer(cle: string): Promise<void>;
}

/** Rejette les clés qui sortiraient de la racine de stockage. */
function verifierCle(cle: string): void {
  if (
    !cle ||
    cle.includes("\0") ||
    cle.includes("\\") ||
    cle.startsWith("/") ||
    /^[a-zA-Z]:/.test(cle) ||
    cle.split("/").some((segment) => segment === ".." || segment === "")
  ) {
    throw new Error("Clé de stockage invalide");
  }
}

export class StockageLocal implements Stockage {
  private readonly racine: string;
  constructor(racine: string) {
    this.racine = path.resolve(racine);
  }
  private chemin(cle: string): string {
    verifierCle(cle);
    const p = path.resolve(this.racine, cle);
    if (!p.startsWith(this.racine + path.sep)) throw new Error("Clé de stockage invalide");
    return p;
  }
  async ecrire(cle: string, data: Buffer): Promise<void> {
    const p = this.chemin(cle);
    await mkdir(path.dirname(p), { recursive: true });
    await writeFile(p, data);
  }
  async ecrireFlux(cle: string, flux: Readable): Promise<void> {
    const p = this.chemin(cle);
    await mkdir(path.dirname(p), { recursive: true });
    await pipeline(flux, createWriteStream(p));
  }
  async lire(cle: string): Promise<Buffer> {
    try {
      return await readFile(this.chemin(cle));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") throw new FichierIntrouvable();
      throw e;
    }
  }
  async supprimer(cle: string): Promise<void> {
    await rm(this.chemin(cle), { force: true });
  }
}

/** Stockage S3 compatible, chiffrement côté serveur (AES256). Non testé en intégration (pas de S3 disponible). */
export class StockageS3 implements Stockage {
  private readonly client: S3Client;
  constructor(private readonly bucket: string, config: { endpoint?: string; region: string; accessKeyId: string; secretAccessKey: string }) {
    this.client = new S3Client({
      region: config.region,
      endpoint: config.endpoint || undefined,
      forcePathStyle: Boolean(config.endpoint),
      credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
    });
  }
  async ecrire(cle: string, data: Buffer, mime: string): Promise<void> {
    verifierCle(cle);
    await this.client.send(
      new PutObjectCommand({ Bucket: this.bucket, Key: cle, Body: data, ContentType: mime, ServerSideEncryption: "AES256" }),
    );
  }
  async ecrireFlux(cle: string, flux: Readable, mime: string): Promise<void> {
    const morceaux: Buffer[] = [];
    for await (const m of flux) morceaux.push(Buffer.from(m));
    await this.ecrire(cle, Buffer.concat(morceaux), mime);
  }
  async lire(cle: string): Promise<Buffer> {
    verifierCle(cle);
    try {
      const r = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: cle }));
      if (!r.Body) throw new FichierIntrouvable();
      return Buffer.from(await r.Body.transformToByteArray());
    } catch (e) {
      if ((e as { name?: string }).name === "NoSuchKey") throw new FichierIntrouvable();
      throw e;
    }
  }
  async supprimer(cle: string): Promise<void> {
    verifierCle(cle);
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: cle }));
  }
}

function exiger(nom: string): string {
  const v = env(nom);
  if (!v) throw new Error(`Variable d'environnement manquante : ${nom}`);
  return v;
}

/** Choisit l'implémentation selon STOCKAGE (« local » par défaut, ou « s3 »). */
let instanceS3: StockageS3 | undefined;

export function stockage(): Stockage {
  if (envOuDefaut("STOCKAGE", "local") === "s3") {
    return (instanceS3 ??= new StockageS3(exiger("S3_BUCKET"), {
      endpoint: env("S3_ENDPOINT"),
      region: exiger("S3_REGION"),
      accessKeyId: exiger("S3_ACCESS_KEY_ID"),
      secretAccessKey: exiger("S3_SECRET_ACCESS_KEY"),
    }));
  }
  return new StockageLocal(envOuDefaut("STOCKAGE_DIR", "./.donnees"));
}

export function cleFichier(agenceId: string, dossierId: string, uuid: string, ext: string): string {
  return `agences/${agenceId}/dossiers/${dossierId}/${uuid}.${ext}`;
}
