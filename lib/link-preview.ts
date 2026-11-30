import "server-only";
import type { Metadata } from "next";
import { headers } from "next/headers";
import type { MemberRole, Shop } from "@/lib/db/schema";
import { shopLogoPath } from "@/lib/logo";
import { APP_NAME, pagePreview } from "@/lib/page-previews";
import { slugOf } from "@/lib/paths";
import { shopLogoVersion } from "@/lib/shop-logos";
import { shopBySlug } from "@/lib/shops";

export type LinkPreview = { title: string; description: string; image: string | null };

/**
 * The preview of a link to `path` (with or without its query string), for
 * Discord and other sites that show one: the page and its shop's name, and
 * the shop's logo when it has one. Read without any session, since Discord's
 * robot isn't signed in. Null for an address outside any existing shop.
 */
export async function shopLinkPreview(path: string): Promise<LinkPreview | null> {
  const slug = slugOf(path);
  const shop = slug ? await shopBySlug(slug) : undefined;
  if (!shop) return null;
  const page = pagePreview(path);
  const logo = await shopLogoVersion(shop.id);
  return {
    title: `${page.page} · ${shop.name}`,
    description: page.description,
    // Discord shows no SVG: the app's own mark is left out.
    image: logo === null ? null : shopLogoPath(shop.slug, logo),
  };
}

/**
 * The preview of an invitation link: the shop it opens and the role it gives,
 * never the name of whoever it is meant for.
 */
export async function invitationLinkPreview(invitation: { shop: Shop; role: MemberRole }): Promise<LinkPreview> {
  const { shop, role } = invitation;
  const logo = await shopLogoVersion(shop.id);
  return {
    title: `Invitation · ${shop.name}`,
    description:
      role === "gerant"
        ? `Une invitation à gérer la boutique « ${shop.name} ».`
        : `Une invitation à rejoindre la boutique « ${shop.name} » comme employé.`,
    image: logo === null ? null : shopLogoPath(shop.slug, logo),
  };
}

/**
 * The page's metadata for a link preview: Open Graph title, description and
 * image (as an absolute address on the site being visited). The browser tab's
 * title is left alone.
 */
export async function previewMetadata(preview: LinkPreview): Promise<Metadata> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  const images = preview.image && host ? [{ url: new URL(preview.image, `${proto}://${host}`).href }] : undefined;
  return {
    description: preview.description,
    openGraph: { title: preview.title, description: preview.description, siteName: APP_NAME, type: "website", images },
  };
}
