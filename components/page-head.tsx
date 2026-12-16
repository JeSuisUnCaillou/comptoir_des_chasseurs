import type { ReactNode } from "react";

/** A page's title, its eyebrow, and its line below (`null`: none). */
export function PageHead({
  eyebrow,
  title,
  children,
}: {
  eyebrow?: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <header className="page-head">
      {eyebrow && <div className="eyebrow">{eyebrow}</div>}
      <h1>{title}</h1>
      {children !== null && (
        <p className="muted" style={{ margin: 0 }}>
          {children ?? "Les comptes et les échanges de la boutique"}
        </p>
      )}
    </header>
  );
}
