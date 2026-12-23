import Link from "@/components/link";
import { notFound } from "next/navigation";
import { DepositStockAction } from "@/components/header-actions";
import { CreatureManager } from "@/components/creature-manager";
import { MapSettings, NewMapForm } from "@/components/map-forms";
import { PageHead } from "@/components/page-head";
import { ShopMap } from "@/components/shop-map";
import { requireMember } from "@/lib/auth/session";
import { shopPath } from "@/lib/paths";
import { mapImageSrc } from "@/lib/shop-map";
import { creatureList, mapPointList, shopMapList } from "@/lib/shop-maps";

/**
 * The Carte page of the shop: its title and its maps as tabs in the bar above
 * the map, the one chosen (the first when none is), then the forms adding a
 * map or changing the one shown, and the shop's list of creatures.
 */
export async function MapPage({ chosen }: { chosen?: string }) {
  const member = await requireMember();
  const maps = await shopMapList(member.shopId);
  const map = chosen === undefined ? maps[0] : maps.find((m) => String(m.id) === chosen);
  if (chosen !== undefined && !map) notFound();
  const [points, creatures] = await Promise.all([map ? mapPointList(member.shopId, map.id) : [], creatureList(member.shopId)]);
  const at = (path: string) => shopPath(member.shop.slug, path);

  const tabs = maps.length > 1 && (
    <nav className="map-tabs" aria-label="Cartes de la boutique">
      {maps.map((m) => (
        <Link key={m.id} href={at(`/carte/${m.id}`)} className="map-tab" aria-current={m.id === map?.id ? "page" : undefined}>
          {m.name}
        </Link>
      ))}
    </nav>
  );

  // The page takes the whole window: no header, the map from the menu to the edges of the screen (see globals.css).
  return (
    <div className="map-page">
      {map ? (
        <ShopMap
          key={map.id}
          mapId={map.id}
          image={{ src: mapImageSrc(member.shop.slug, map), width: map.width, height: map.height }}
          points={points}
          creatures={creatures}
          action={
            // Back from a hunt, its spoils go into the stock straight from the map.
            <DepositStockAction at={at} className="btn btn-small map-stock" />
          }
          heading={
            <>
              <h1 className="map-title">Carte</h1>
              {tabs}
            </>
          }
        />
      ) : (
        <div className="map-page-empty">
          <PageHead title="Carte">Pas encore de carte : ajoute la première ci-dessous.</PageHead>
        </div>
      )}
      <div className="map-tools-row">
        {map && <MapSettings key={map.id} id={map.id} name={map.name} points={points.length} />}
        <NewMapForm open={!map} />
        <CreatureManager creatures={creatures} />
      </div>
    </div>
  );
}
