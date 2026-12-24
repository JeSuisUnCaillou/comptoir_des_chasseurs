import NextLink from "next/link";
import type { ComponentProps } from "react";

export { useLinkStatus } from "next/link";

/**
 * The app's links: next/link that never prefetches, neither on screen nor
 * under the pointer or a finger. Every page of a shop is dynamic, so a
 * prefetch renders the shop's layout on the server for a page nobody may
 * open: that was most of the server's CPU on Vercel (#684). A click loads
 * its page then; the menu and header links show it coming (PendingSpinner).
 */
export default function Link(props: ComponentProps<typeof NextLink>) {
  return <NextLink {...props} prefetch={false} />;
}
