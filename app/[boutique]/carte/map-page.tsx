import Link from "next/link";
import { notFound } from "next/navigation";
import { MapSettings, NewMapForm } from "@/components/map-forms";
import { PageHead } from "@/components/page-head";
import { ShopMap } from "@/components/shop-map";
import { requireMember } from "@/lib/auth/session";
import { shopPath } from "@/lib/paths";
import { mapImageSrc } from "@/lib/shop-map";
import { mapPointList, shopMapList } from "@/lib/shop-maps";

/**
 * The Carte page of the shop: its maps as tabs, the one chosen (the first when
 * none is), and the forms adding a map or changing the one shown.
 */
export async function MapPage({ chosen }: { chosen?: string }) {
  const member = await requireMember();
  const maps = await shopMapList(member.shopId);
  const map = chosen === undefined ? maps[0] : maps.find((m) => String(m.id) === chosen);
  if (chosen !== undefined && !map) notFound();
  const points = map ? await mapPointList(member.shopId, map.id) : [];
  const at = (path: string) => shopPath(member.shop.slug, path);

  return (
    <>
      <PageHead title="Carte">Les coins de chasse et les lieux notés par les membres de la boutique.</PageHead>
      {maps.length > 1 && (
        <nav className="map-tabs" aria-label="Cartes de la boutique">
          {maps.map((m) => (
            <Link key={m.id} href={at(`/carte/${m.id}`)} className="map-tab" aria-current={m.id === map?.id ? "page" : undefined}>
              {m.name}
            </Link>
          ))}
        </nav>
      )}
      {map ? (
        <ShopMap
          key={map.id}
          mapId={map.id}
          image={{ src: mapImageSrc(member.shop.slug, map), width: map.width, height: map.height }}
          points={points}
        />
      ) : (
        <p className="muted">Pas encore de carte : ajoute la première ci-dessous.</p>
      )}
      <div className="map-tools-row">
        {map && <MapSettings key={map.id} id={map.id} name={map.name} points={points.length} />}
        <NewMapForm open={!map} />
      </div>
    </>
  );
}
