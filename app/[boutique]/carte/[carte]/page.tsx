import { MapPage } from "../map-page";

/** /<slug>/carte/<id>: one of the shop's maps. */
export default async function UneCarte({ params }: { params: Promise<{ carte: string }> }) {
  return <MapPage chosen={(await params).carte} />;
}
