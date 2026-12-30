import type { StockItem } from "@/components/stock-board";

type Facts = Pick<StockItem, "privileged" | "bulk" | "transformation" | "margin">;

export function hasFacts(item: Facts) {
  return item.privileged.length > 0 || Boolean(item.bulk || item.transformation || item.margin);
}

/** A merchandise's prices beyond its line: the privileged groups' buybacks, wholesale, the hides' transformation, the margin. */
export function StockFacts({ item, children }: { item: Facts; children?: React.ReactNode }) {
  return (
    <dl className="stock-facts">
      {children}
      {item.privileged.map((g) => (
        <div key={g.groupId}>
          <dt className="privileged">Rachat · {g.name}</dt>
          <dd className="minus">{g.price}</dd>
        </div>
      ))}
      {item.bulk && (
        <div>
          <dt>Gros</dt>
          <dd>
            Dès {item.bulk.min}&nbsp;: {item.bulk.price}
          </dd>
        </div>
      )}
      {item.transformation && (
        <div>
          <dt>Transformation</dt>
          <dd>{item.transformation}</dd>
        </div>
      )}
      {item.margin && (
        <div>
          <dt>Bénéfice brut</dt>
          <dd className="plus">{item.margin}</dd>
        </div>
      )}
    </dl>
  );
}
