"use client";

import NextLink from "next/link";
import { useRouter } from "next/navigation";
import type { ComponentProps } from "react";

export { useLinkStatus } from "next/link";

/**
 * The app's links: next/link, prefetched only once the pointer is on it or a
 * finger touches it, never because it shows on screen. Every page of a shop
 * is dynamic, so a prefetch renders the shop's layout on the server: done for
 * each link in view, that was most of the server's CPU on Vercel (#684).
 * Once that prefetch has arrived, a click shows the loading screen at once.
 */
export default function Link({ onMouseEnter, onTouchStart, ...props }: ComponentProps<typeof NextLink>) {
  const router = useRouter();
  const intent = () => {
    if (typeof props.href === "string") router.prefetch(props.href);
  };
  return (
    <NextLink
      prefetch={false}
      {...props}
      onMouseEnter={(e) => {
        onMouseEnter?.(e);
        intent();
      }}
      onTouchStart={(e) => {
        onTouchStart?.(e);
        intent();
      }}
    />
  );
}
