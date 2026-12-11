import "server-only";
import type { Metadata } from "next";
import { headers } from "next/headers";
import type { MemberRole, Shop } from "@/lib/db/schema";
import { shopLogoPath } from "@/lib/logo";
import { APP_NAME, APP_PREVIEW_IMAGE, type LinkPreview, pagePreview } from "@/lib/page-previews";
import { PATH_HEADER } from "@/lib/auth/return-path";
import { slugOf } from "@/lib/paths";
import { shopLogoVersion } from "@/lib/shop-logos";
import { shopBySlug } from "@/lib/shops";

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
    image: logo === null ? APP_PREVIEW_IMAGE : shopLogoPath(shop.slug, logo),
    siteName: APP_NAME,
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
    image: logo === null ? APP_PREVIEW_IMAGE : shopLogoPath(shop.slug, logo),
    siteName: APP_NAME,
  };
}

/** The address being visited (/…, with its query string), as proxy.ts passes it. */
export async function visitedPath(): Promise<string> {
  return (await headers()).get(PATH_HEADER) ?? "/";
}

/**
 * The page's metadata for a link preview, as Discord, WhatsApp, Facebook or
 * X read it: Open Graph and Twitter title, description, image and the
 * address `path` of the shared page, all absolute on the site being visited
 * (the app answers on several domains). The browser tab's title is left alone.
 */
export async function previewMetadata(preview: LinkPreview, path: string): Promise<Metadata> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  const absolute = (address: string) => (host ? new URL(address, `${proto}://${host}`).href : undefined);
  const { title, description, siteName } = preview;
  const image = absolute(preview.image);
  return {
    description,
    openGraph: {
      title,
      description,
      siteName,
      type: "website",
      locale: "fr_FR",
      url: absolute(path),
      images: image ? [{ url: image, alt: title }] : undefined,
    },
    twitter: { card: "summary", title, description, images: image ? [image] : undefined },
  };
}
