import type { NextConfig } from "next";
import { BARDES_PATH, FIRST_SHOP_SLUG, OLD_BARDES_PATH, SHOP_PAGES } from "./lib/paths";

const nextConfig: NextConfig = {
  // The image of a shop's map goes up through a Server Action (MAP_MAX_BYTES in
  // lib/shop-map.ts); Vercel caps a request body at 4.5 MB anyway.
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  // Before shops, the comptoir's pages were at the root (/inventaire…):
  // bookmarks and old links still lead there.
  async redirects() {
    return [
      ...SHOP_PAGES.map((page) => ({
        source: `/${page}/:path*`,
        destination: `/${FIRST_SHOP_SLUG}/${page}/:path*`,
        permanent: false,
      })),
      // The bards' page was first spelt « Libre-Ciel ».
      { source: `${OLD_BARDES_PATH}/:path*`, destination: `${BARDES_PATH}/:path*`, permanent: false },
      // The bards' invitation links are gone (#668): an old one leads to their page.
      { source: `${BARDES_PATH}/invitation/:token`, destination: BARDES_PATH, permanent: false },
    ];
  },
};

export default nextConfig;
