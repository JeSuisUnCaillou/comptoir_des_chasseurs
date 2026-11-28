import { PageHead } from "@/components/page-head";
import { ShopMap } from "@/components/shop-map";
import { requireMember } from "@/lib/auth/session";
import { shopMapImagePath } from "@/lib/shop-map";
import { mapPointList, shopMapInfo } from "@/lib/shop-maps";

export default async function Carte() {
  const member = await requireMember();
  const [map, points] = await Promise.all([shopMapInfo(member.shopId), mapPointList(member.shopId)]);
  const image = map && { src: shopMapImagePath(member.shop.slug, map.version), width: map.width, height: map.height };
  return (
    <>
      <PageHead title="Carte">Les coins de chasse et les lieux notés par les membres de la boutique.</PageHead>
      <ShopMap image={image} points={points} />
    </>
  );
}
