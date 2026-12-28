import { CSP_IMAGE } from "@/src/config/entetes-fichiers";
import type { NextRequest } from "next/server";
import { lirePhotoImpression, signaturePhotoValide } from "@/src/export/photo-impression";

export const dynamic = "force-dynamic";

const introuvable = () => new Response(null, { status: 404 });

/** Photo d'un document imprimable, sur adresse signée et de courte durée uniquement ; sinon 404. */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string; photoId: string }> }) {
  const { id, photoId } = await ctx.params;
  const q = req.nextUrl.searchParams;
  if (!signaturePhotoValide(id, photoId, q.get("exp"), q.get("sig"))) return introuvable();
  const jpeg = await lirePhotoImpression(id, photoId);
  if (!jpeg) return introuvable();
  return new Response(new Uint8Array(jpeg), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=1800", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": CSP_IMAGE },
  });
}
