import type { Metadata } from "next";
import type { ReactNode } from "react";
import { previewMetadata, visitedPath } from "@/lib/link-preview";
import { APP_NAME, APP_PREVIEW } from "@/lib/page-previews";
import { APP_LOGO } from "@/lib/logo";
import "./globals.css";

/** The app's own tab and link preview, which a page of a shop, an invitation or the bards replace. */
export async function generateMetadata(): Promise<Metadata> {
  return {
    title: APP_NAME,
    icons: { icon: { url: APP_LOGO, type: "image/svg+xml" } },
    ...(await previewMetadata(APP_PREVIEW, await visitedPath())),
  };
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
