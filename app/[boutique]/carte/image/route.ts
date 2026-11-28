import { requireMember } from "@/lib/auth/session";
import { shopMapImage } from "@/lib/shop-maps";

/**
 * /<slug>/carte/image: the image of the shop's map, for its members only.
 * Its links carry ?v=<version>, which changes with each upload, so it can be
 * cached for good.
 */
export async function GET(request: Request) {
  const member = await requireMember();
  const map = await shopMapImage(member.shopId);
  if (!map) return new Response("Pas de carte", { status: 404 });
  const versioned = new URL(request.url).searchParams.has("v");
  return new Response(new Uint8Array(map.data), {
    headers: {
      "Content-Type": map.contentType,
      "Cache-Control": versioned ? "private, max-age=31536000, immutable" : "no-cache",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
