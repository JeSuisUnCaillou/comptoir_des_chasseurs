import { requireMember } from "@/lib/auth/session";
import { shopMapImage } from "@/lib/shop-maps";

/**
 * /<slug>/carte/<id>/image: the uploaded image of a map of the shop, for its
 * members only. Its links carry ?v=<version>, which changes with each upload,
 * so it can be cached for good.
 */
export async function GET(request: Request, { params }: { params: Promise<{ carte: string }> }) {
  const member = await requireMember();
  const id = Number((await params).carte);
  const map = Number.isInteger(id) ? await shopMapImage(member.shopId, id) : undefined;
  if (!map) return new Response("Pas d'image", { status: 404 });
  const versioned = new URL(request.url).searchParams.has("v");
  return new Response(new Uint8Array(map.data), {
    headers: {
      "Content-Type": map.contentType,
      "Cache-Control": versioned ? "private, max-age=31536000, immutable" : "no-cache",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
